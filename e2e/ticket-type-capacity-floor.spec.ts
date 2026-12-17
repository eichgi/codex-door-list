import { expect, test } from "@playwright/test";
import {
  addRegistration,
  addTicketType,
  createCapacityEvent,
  deleteCapacityEvent,
  missingCapacityE2eConfiguration,
  signIn,
} from "./capacity-test-helpers";

test.skip(missingCapacityE2eConfiguration, "Configura las credenciales E2E del organizador.");

test("protege cada tipo, identifica su nombre y permite cero sin ventas", async ({ page }) => {
  const title = `Piso tipo ${Date.now()}`;
  const longName = "VIP — Noche & Día 🎟️ / Acceso preferente";
  await signIn(page);

  try {
    const eventCard = await createCapacityEvent(page, title, 6);
    await addTicketType(eventCard, longName, 5);
    await addTicketType(eventCard, "Sin ventas", 1);
    await addRegistration(eventCard, longName, "Dos asistentes", 2);

    const capacity = eventCard.getByRole("region", { name: "Límites de capacidad" });
    await capacity.getByLabel(`Cupo de ${longName}`).fill("1");
    await capacity.getByRole("button", { name: "Guardar límites" }).click();
    await expect(capacity.getByRole("alert")).toContainText(
      `No se pudo reducir el cupo de ${longName} a 1 porque ya se vendieron 2 entradas de este tipo.`,
    );
    await expect(capacity.getByLabel(`Cupo de ${longName}`)).toHaveValue("5");

    await capacity.getByLabel(`Cupo de ${longName}`).fill("2");
    await capacity.getByLabel("Cupo de Sin ventas").fill("0");
    await capacity.getByRole("button", { name: "Guardar límites" }).click();
    await expect(capacity.getByLabel(`Cupo de ${longName}`)).toHaveValue("2");
    await expect(capacity.getByLabel("Cupo de Sin ventas")).toHaveValue("0");
  } finally {
    await deleteCapacityEvent(page, title);
  }
});
