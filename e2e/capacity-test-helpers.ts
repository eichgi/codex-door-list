import { expect, type Page } from "@playwright/test";

export const organizerEmail = process.env.E2E_ORGANIZER_EMAIL;
export const organizerPassword = process.env.E2E_ORGANIZER_PASSWORD;

export const missingCapacityE2eConfiguration =
  !organizerEmail || !organizerPassword;

export async function signIn(page: Page) {
  await page.goto("/acceso?next=/organizador");
  await page.getByLabel("Correo", { exact: true }).fill(organizerEmail!);
  await page.getByLabel("Contraseña", { exact: true }).fill(organizerPassword!);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/organizador$/);
}

export async function createCapacityEvent(
  page: Page,
  title: string,
  maxCapacity: number,
) {
  const createEventForm = page.getByRole("region", { name: "Crear evento" });
  await createEventForm.getByLabel("Nombre").fill(title);
  await createEventForm.getByLabel("Sede").fill("Sede de pruebas");
  await createEventForm
    .getByLabel("Fecha y hora")
    .fill(new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 16));
  await createEventForm.getByLabel("Aforo total").fill(String(maxCapacity));
  await createEventForm.getByRole("button", { name: "Crear evento" }).click();

  const eventCard = page.locator("article").filter({ hasText: title });
  await expect(eventCard).toBeVisible();
  return eventCard;
}

export async function addTicketType(
  eventCard: ReturnType<Page["locator"]>,
  name: string,
  maxCapacity: number,
) {
  const region = eventCard.getByRole("region", { name: "Tipos de entrada" });
  await region.getByLabel("Nombre").first().fill(name);
  await region.getByLabel("Aforo").first().fill(String(maxCapacity));
  await region.getByRole("button", { name: "Agregar tipo" }).click();
  await expect(region.getByLabel("Nombre").last()).toHaveValue(name);
}

export async function addRegistration(
  eventCard: ReturnType<Page["locator"]>,
  ticketTypeName: string,
  buyerName: string,
  quantity: number,
) {
  const region = eventCard.getByRole("region", { name: "Inscripciones" });
  await region.getByLabel("Tipo de entrada").selectOption({ label: ticketTypeName });
  await region.getByLabel("Asistente").first().fill(buyerName);
  await region.getByLabel("Cantidad").first().fill(String(quantity));
  await region.getByRole("button", { name: "Registrar inscripción" }).click();
  await expect(region.getByLabel("Asistente").last()).toHaveValue(buyerName);
}

export async function deleteCapacityEvent(
  page: Page,
  title: string,
) {
  await page.goto("/organizador");
  const eventCard = page.locator("article").filter({ hasText: title });
  if (await eventCard.isVisible()) {
    await eventCard.getByRole("button", { name: "Eliminar evento" }).click();
    await expect(eventCard).toHaveCount(0);
  }
}
