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

test("rechaza y acepta reducciones del aforo con feedback accesible", async ({ page }) => {
  const title = `Piso evento ${Date.now()}`;
  await signIn(page);

  try {
    const eventCard = await createCapacityEvent(page, title, 5);
    await addTicketType(eventCard, "General", 5);
    await addRegistration(eventCard, "General", "Tres asistentes", 3);

    const capacity = eventCard.getByRole("region", { name: "Límites de capacidad" });
    await capacity.getByLabel("Aforo total").fill("2");
    await capacity.getByRole("button", { name: "Guardar límites" }).click();
    const alert = capacity.getByRole("alert");
    await expect(alert).toContainText(
      "No se pudo reducir el aforo del evento a 2 porque ya se vendieron 3 entradas.",
    );
    await expect(capacity.getByLabel("Aforo total")).toHaveValue("5");

    await capacity.getByLabel("Aforo total").fill("3");
    await capacity.getByLabel("Cupo de General").fill("3");
    await capacity.getByRole("button", { name: "Guardar límites" }).click();
    await expect(capacity.getByText("Los límites de capacidad se guardaron correctamente.")).toBeVisible();
    await expect(capacity.getByLabel("Aforo total")).toHaveValue("3");
  } finally {
    await deleteCapacityEvent(page, title);
  }
});
