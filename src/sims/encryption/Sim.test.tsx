// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import data from "../../content/sims/encryption.json";
import Sim from "./Sim";
import { paramsSchema } from "./model";

const params = paramsSchema.parse(data.params);
const holds = (name: string) => screen.getByRole("list", { name });

describe("encryption sim", () => {
  it("stores only the encrypted data key, and shows an AccessDenied read when kms:Decrypt is missing", async () => {
    const user = userEvent.setup();
    render(<Sim params={params} />);
    const next = screen.getByRole("button", { name: "Next" });
    for (let i = 0; i < 3; i++) await user.click(next);
    expect(
      within(holds("Storage (S3) holds")).getByText("Encrypted data key"),
    ).toBeTruthy();
    expect(
      within(holds("Storage (S3) holds")).queryByText("Plaintext data key"),
    ).toBeNull();
    await user.click(
      screen.getByRole("checkbox", { name: /no kms:Decrypt permission/ }),
    );
    for (let i = 0; i < 2; i++) await user.click(next);
    expect(screen.getByText(/Decrypt \(AccessDenied\)/)).toBeTruthy();
    expect(
      within(holds("The app's memory holds")).queryByText("Plaintext data key"),
    ).toBeNull();
  });

  it("moves from CloudHSM to a custom key store when services must keep using KMS", async () => {
    const user = userEvent.setup();
    render(<Sim params={params} />);
    await user.click(
      screen.getByRole("checkbox", {
        name: /single-tenant, FIPS-validated HSMs/,
      }),
    );
    expect(screen.getByRole("status").textContent).toContain("AWS CloudHSM");
    await user.click(
      screen.getByRole("checkbox", { name: /keep using the KMS API/ }),
    );
    expect(screen.getByRole("status").textContent).toContain(
      "custom key store",
    );
  });
});
