export type EventCapacityViolation = {
  limit: "event";
  requestedCapacity: number;
  soldCount: number;
};

export type TicketTypeCapacityViolation = {
  limit: "ticketType";
  requestedCapacity: number;
  soldCount: number;
  ticketTypeId: string;
  ticketTypeName: string;
};

export type CapacityViolation =
  | EventCapacityViolation
  | TicketTypeCapacityViolation;

export type CapacityUpdateState =
  | { status: "idle"; message: ""; violations: [] }
  | { status: "success"; message: string; violations: [] }
  | {
      status: "error";
      message: string;
      violations: CapacityViolation[];
    };

export const initialCapacityUpdateState: CapacityUpdateState = {
  status: "idle",
  message: "",
  violations: [],
};

export type TicketTypeCapacityInput = {
  ticketTypeId: string;
  maxCapacity: number;
};
