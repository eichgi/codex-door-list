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

test("enumera todas las infracciones y no persiste cambios parciales", async ({ page }) => {
  const title = `Piso compuesto ${Date.now()}`;
  await signIn(page);

  try {
    const eventCard = await createCapacityEvent(page, title, 6);
    await addTicketType(eventCard, "General", 3);
    await addTicketType(eventCard, "VIP", 3);
    await addRegistration(eventCard, "General", "General dos", 2);
    await addRegistration(eventCard, "VIP", "VIP dos", 2);

    const capacity = eventCard.getByRole("region", { name: "Límites de capacidad" });
    await capacity.getByLabel("Aforo total").fill("3");
    await capacity.getByLabel("Cupo de General").fill("1");
    await capacity.getByLabel("Cupo de VIP").fill("1");
    await capacity.getByRole("button", { name: "Guardar límites" }).click();

    const alert = capacity.getByRole("alert");
    await expect(alert).toContainText("aforo del evento");
    await expect(alert).toContainText("cupo de General");
    await expect(alert).toContainText("cupo de VIP");
    await expect(capacity.getByLabel("Aforo total")).toHaveValue("6");
    await expect(capacity.getByLabel("Cupo de General")).toHaveValue("3");
    await expect(capacity.getByLabel("Cupo de VIP")).toHaveValue("3");
  } finally {
    await deleteCapacityEvent(page, title);
  }
});
