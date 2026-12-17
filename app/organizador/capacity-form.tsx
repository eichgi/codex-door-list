"use client";

import { useActionState, useEffect, useRef } from "react";
import { formatCapacityViolation } from "@/lib/capacity/errors";
import { initialCapacityUpdateState } from "@/lib/capacity/types";
import { updateCapacityLimits } from "./actions";

type CapacityTicketType = {
  id: string;
  name: string;
  maxCapacity: number;
  soldCount: number;
};

type CapacityFormProps = {
  eventId: string;
  eventMaxCapacity: number;
  eventSoldCount: number;
  ticketTypes: CapacityTicketType[];
};

const fieldClassName =
  "mt-2 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-base text-white transition placeholder:text-slate-500 focus-visible:border-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/30";

export function CapacityForm({
  eventId,
  eventMaxCapacity,
  eventSoldCount,
  ticketTypes,
}: CapacityFormProps) {
  const [state, formAction, pending] = useActionState(
    updateCapacityLimits,
    initialCapacityUpdateState,
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status !== "idle") formRef.current?.reset();
  }, [state]);

  return (
    <section
      aria-labelledby={`capacity-limits-${eventId}`}
      className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6"
    >
      <div className="max-w-2xl">
        <h4
          id={`capacity-limits-${eventId}`}
          className="text-xl font-bold tracking-tight"
        >
          Límites de capacidad
        </h4>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          Ajusta el aforo y los cupos en una sola operación. Ningún límite puede
          quedar por debajo de las entradas vendidas.
        </p>
      </div>

      <form ref={formRef} action={formAction} className="mt-5 grid gap-5">
        <input type="hidden" name="eventId" value={eventId} />
        <div className="grid gap-5 md:grid-cols-2">
          <label className="min-w-0 text-sm font-medium text-slate-300">
            Aforo total
            <input
              aria-describedby={`event-capacity-help-${eventId}`}
              className={fieldClassName}
              defaultValue={eventMaxCapacity}
              min="0"
              name="eventMaxCapacity"
              required
              type="number"
            />
            <span
              id={`event-capacity-help-${eventId}`}
              className="mt-2 block text-sm text-slate-400"
            >
              {eventSoldCount} entradas vendidas en total
            </span>
          </label>

          {ticketTypes.map((ticketType) => {
            const helpId = `ticket-capacity-help-${ticketType.id}`;
            return (
              <label
                className="min-w-0 text-sm font-medium text-slate-300"
                key={ticketType.id}
              >
                <span className="block break-words">
                  Cupo de {ticketType.name}
                </span>
                <input
                  type="hidden"
                  name="ticketTypeId"
                  value={ticketType.id}
                />
                <input
                  aria-describedby={helpId}
                  className={fieldClassName}
                  defaultValue={ticketType.maxCapacity}
                  min="0"
                  name="ticketTypeMaxCapacity"
                  required
                  type="number"
                />
                <span id={helpId} className="mt-2 block text-sm text-slate-400">
                  {ticketType.soldCount} vendidas de este tipo
                </span>
              </label>
            );
          })}
        </div>

        {state.status === "error" && (
          <div
            aria-live="assertive"
            className="rounded-2xl border border-red-400/30 bg-red-950/60 p-4 text-sm leading-6 text-red-100"
            role="alert"
          >
            <p>{state.message}</p>
            {state.violations.length > 1 && (
              <ul className="mt-3 list-disc space-y-2 ps-5">
                {state.violations.map((violation) => (
                  <li
                    className="break-words"
                    key={
                      violation.limit === "event"
                        ? "event"
                        : violation.ticketTypeId
                    }
                  >
                    {formatCapacityViolation(violation)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {state.status === "success" && (
          <p
            aria-live="polite"
            className="rounded-2xl border border-emerald-400/30 bg-emerald-950/60 p-4 text-sm text-emerald-100"
            role="status"
          >
            {state.message}
          </p>
        )}

        <div>
          <button
            className="rounded-xl bg-sky-300 px-5 py-3 font-bold text-slate-950 transition hover:bg-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            {pending ? "Guardando límites…" : "Guardar límites"}
          </button>
        </div>
      </form>
    </section>
  );
}
