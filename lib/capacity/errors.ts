import type {
  CapacityUpdateState,
  CapacityViolation,
} from "./types.ts";

export const capacityFallbackMessage =
  "No fue posible guardar los límites de capacidad.";

type ProviderError = {
  code?: unknown;
  details?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonnegativeInteger(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0;
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

function parseDetail(details: unknown): unknown {
  if (typeof details !== "string") return details;

  try {
    return JSON.parse(details);
  } catch {
    return null;
  }
}

function parseViolation(value: unknown): CapacityViolation | null {
  if (!isRecord(value)) return null;

  const requestedCapacity = value.requested_capacity;
  const soldCount = value.sold_count;

  if (
    !isNonnegativeInteger(requestedCapacity) ||
    !isNonnegativeInteger(soldCount)
  ) {
    return null;
  }

  if (value.limit === "event") {
    return { limit: "event", requestedCapacity, soldCount };
  }

  if (
    value.limit === "ticket_type" &&
    isUuid(value.ticket_type_id) &&
    typeof value.ticket_type_name === "string" &&
    value.ticket_type_name.length > 0
  ) {
    return {
      limit: "ticketType",
      requestedCapacity,
      soldCount,
      ticketTypeId: value.ticket_type_id,
      ticketTypeName: value.ticket_type_name,
    };
  }

  return null;
}

export function formatCapacityViolation(
  violation: CapacityViolation,
): string {
  if (violation.limit === "event") {
    return `No se pudo reducir el aforo del evento a ${violation.requestedCapacity} porque ya se vendieron ${violation.soldCount} entradas.`;
  }

  return `No se pudo reducir el cupo de ${violation.ticketTypeName} a ${violation.requestedCapacity} porque ya se vendieron ${violation.soldCount} entradas de este tipo.`;
}

export function capacityUpdateStateFromError(
  error: unknown,
): CapacityUpdateState {
  const fallback: CapacityUpdateState = {
    status: "error",
    message: capacityFallbackMessage,
    violations: [],
  };

  if (!isRecord(error) || (error as ProviderError).code !== "P2001") {
    return fallback;
  }

  const detail = parseDetail((error as ProviderError).details);
  if (!isRecord(detail) || !Array.isArray(detail.violations)) return fallback;

  const violations = detail.violations.map(parseViolation);
  if (
    violations.length === 0 ||
    violations.some((violation) => violation === null)
  ) {
    return fallback;
  }

  const parsedViolations = violations as CapacityViolation[];

  return {
    status: "error",
    message:
      parsedViolations.length === 1
        ? formatCapacityViolation(parsedViolations[0])
        : "No se pudieron guardar los límites porque algunos valores son menores que las entradas vendidas.",
    violations: parsedViolations,
  };
}
