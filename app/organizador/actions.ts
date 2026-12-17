"use server";

import { revalidatePath } from "next/cache";
import {
  capacityFallbackMessage,
  capacityUpdateStateFromError,
} from "@/lib/capacity/errors";
import type {
  CapacityUpdateState,
  TicketTypeCapacityInput,
} from "@/lib/capacity/types";
import { logProviderError, providerErrorMessages } from "@/lib/provider-errors";
import { createClient } from "@/lib/supabase/server";

const dashboard = "/organizador";

function text(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

function positiveNumber(formData: FormData, name: string) {
  const parsed = Number(formData.get(name));
  if (!Number.isInteger(parsed) || parsed < 1) throw new Error("El valor debe ser un entero positivo.");
  return parsed;
}

function nonnegativeNumber(formData: FormData, name: string) {
  const parsed = Number(formData.get(name));
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error("El valor debe ser un entero mayor o igual a cero.");
  }
  return parsed;
}

async function organizer() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autorizado.");
  return { supabase, user };
}

function complete(error: { message: string } | null, publicMessage: string) {
  if (error) {
    logProviderError(publicMessage, error);
    throw new Error(publicMessage);
  }
  revalidatePath(dashboard);
}

export async function createEvent(formData: FormData) {
  const { supabase, user } = await organizer();
  const { error } = await supabase.from("events").insert({
    owner_id: user.id, title: text(formData, "title"), venue: text(formData, "venue"),
    starts_at: text(formData, "starts_at"), max_capacity: nonnegativeNumber(formData, "max_capacity"),
    description: text(formData, "description") || null,
  });
  complete(error, providerErrorMessages.createEvent);
}

export async function updateEvent(formData: FormData) {
  const { supabase } = await organizer();
  const { error } = await supabase.from("events").update({
    title: text(formData, "title"), venue: text(formData, "venue"), starts_at: text(formData, "starts_at"),
    description: text(formData, "description") || null,
    status: text(formData, "status"),
  }).eq("id", text(formData, "event_id"));
  complete(error, providerErrorMessages.updateEvent);
}

export async function deleteEvent(formData: FormData) {
  const { supabase } = await organizer();
  const { error } = await supabase.from("events").delete().eq("id", text(formData, "event_id"));
  complete(error, providerErrorMessages.deleteEvent);
}

export async function createTicketType(formData: FormData) {
  const { supabase } = await organizer();
  const { error } = await supabase.from("ticket_types").insert({
    event_id: text(formData, "event_id"), name: text(formData, "name"), max_capacity: nonnegativeNumber(formData, "max_capacity"),
  });
  complete(error, providerErrorMessages.createTicketType);
}

export async function updateTicketType(formData: FormData) {
  const { supabase } = await organizer();
  const { error } = await supabase.from("ticket_types").update({
    name: text(formData, "name"),
  }).eq("id", text(formData, "ticket_type_id"));
  complete(error, providerErrorMessages.updateTicketType);
}

export async function deleteTicketType(formData: FormData) {
  const { supabase } = await organizer();
  const { error } = await supabase.from("ticket_types").delete().eq("id", text(formData, "ticket_type_id"));
  complete(error, providerErrorMessages.deleteTicketType);
}

export async function createRegistration(formData: FormData) {
  const { supabase } = await organizer();
  const { error } = await supabase.from("registrations").insert({
    event_id: text(formData, "event_id"), ticket_type_id: text(formData, "ticket_type_id"),
    buyer_name: text(formData, "buyer_name"), buyer_email: text(formData, "buyer_email") || null,
    quantity: positiveNumber(formData, "quantity"),
  });
  complete(error, providerErrorMessages.createRegistration);
}

export async function updateRegistration(formData: FormData) {
  const { supabase } = await organizer();
  const { error } = await supabase.from("registrations").update({
    buyer_name: text(formData, "buyer_name"), buyer_email: text(formData, "buyer_email") || null,
    quantity: positiveNumber(formData, "quantity"),
  }).eq("id", text(formData, "registration_id"));
  complete(error, providerErrorMessages.updateRegistration);
}

export async function deleteRegistration(formData: FormData) {
  const { supabase } = await organizer();
  const { error } = await supabase.from("registrations").delete().eq("id", text(formData, "registration_id"));
  complete(error, providerErrorMessages.deleteRegistration);
}

async function saveCapacityLimits(
  eventId: string,
  eventMaxCapacity: number | null,
  ticketTypeLimits: TicketTypeCapacityInput[],
): Promise<CapacityUpdateState> {
  try {
    const { supabase } = await organizer();
    const { error } = await supabase.rpc("update_event_capacity_limits", {
      p_event_id: eventId,
      p_event_max_capacity: eventMaxCapacity,
      p_ticket_type_limits: ticketTypeLimits.map((ticketType) => ({
        ticket_type_id: ticketType.ticketTypeId,
        max_capacity: ticketType.maxCapacity,
      })),
    });

    if (error) {
      const state = capacityUpdateStateFromError(error);
      if (state.violations.length === 0) {
        logProviderError("No fue posible guardar los límites de capacidad", error);
      }
      return state;
    }

    revalidatePath(dashboard);
    return {
      status: "success",
      message: "Los límites de capacidad se guardaron correctamente.",
      violations: [],
    };
  } catch (error) {
    if (error instanceof Error) {
      logProviderError("No fue posible guardar los límites de capacidad", error);
    }
    return {
      status: "error",
      message: capacityFallbackMessage,
      violations: [],
    };
  }
}

export async function updateEventCapacity(
  _previousState: CapacityUpdateState,
  formData: FormData,
): Promise<CapacityUpdateState> {
  try {
    return await saveCapacityLimits(
      text(formData, "eventId"),
      nonnegativeNumber(formData, "maxCapacity"),
      [],
    );
  } catch {
    return {
      status: "error",
      message: capacityFallbackMessage,
      violations: [],
    };
  }
}

export async function updateTicketTypeCapacity(
  _previousState: CapacityUpdateState,
  formData: FormData,
): Promise<CapacityUpdateState> {
  try {
    return await saveCapacityLimits(text(formData, "eventId"), null, [
      {
        ticketTypeId: text(formData, "ticketTypeId"),
        maxCapacity: nonnegativeNumber(formData, "maxCapacity"),
      },
    ]);
  } catch {
    return {
      status: "error",
      message: capacityFallbackMessage,
      violations: [],
    };
  }
}

export async function updateCapacityLimits(
  _previousState: CapacityUpdateState,
  formData: FormData,
): Promise<CapacityUpdateState> {
  try {
    const ticketTypeIds = formData.getAll("ticketTypeId").map(String);
    const ticketTypeCapacities = formData.getAll("ticketTypeMaxCapacity");

    if (ticketTypeIds.length !== ticketTypeCapacities.length) {
      return {
        status: "error",
        message: capacityFallbackMessage,
        violations: [],
      };
    }

    const ticketTypeLimits = ticketTypeIds.map((ticketTypeId, index) => {
      const maxCapacity = Number(ticketTypeCapacities[index]);
      if (!Number.isInteger(maxCapacity) || maxCapacity < 0) {
        throw new Error("Invalid TicketType capacity");
      }
      return { ticketTypeId, maxCapacity };
    });

    return await saveCapacityLimits(
      text(formData, "eventId"),
      nonnegativeNumber(formData, "eventMaxCapacity"),
      ticketTypeLimits,
    );
  } catch {
    return {
      status: "error",
      message: capacityFallbackMessage,
      violations: [],
    };
  }
}
