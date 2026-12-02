import { expect, test as setup } from "@playwright/test";

import { ADMIN, ADMIN_STATE, login } from "./helpers";

setup("iniciar sesión como dueño", async ({ page }) => {
  await login(page, ADMIN);
  await expect(page).toHaveURL(/\/admin$/);
  await page.context().storageState({ path: ADMIN_STATE });
});
