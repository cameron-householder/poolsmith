import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Home", () => {
  it("shows the engine's ideal pH range for a plaster pool", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: "Poolsmith" })).toBeInTheDocument();
    expect(screen.getByTestId("ph-ideal")).toHaveTextContent("7.4–7.6");
  });
});
