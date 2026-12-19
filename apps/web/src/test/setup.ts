import * as matchers from "@testing-library/jest-dom/matchers";
import { cleanup } from "@testing-library/react";
import { afterEach, expect } from "vitest";

// Registered on this file's own `expect`. The side-effect import "@testing-library/jest-dom/vitest"
// extends whichever `expect` jest-dom resolves for itself, and in rare runs that was not the one
// the test file used ("Invalid Chai property: toBeInTheDocument").
expect.extend(matchers);

afterEach(cleanup);
