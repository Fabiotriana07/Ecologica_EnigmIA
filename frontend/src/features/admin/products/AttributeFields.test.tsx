import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { AttributeFields } from "@/features/listings/wizard/AttributeFields";
import type { AttributeValues } from "@/features/listings/wizard/attributes";
import type { AttributeSchema } from "@/types";

const schema: AttributeSchema = {
  fields: [
    {
      key: "capacity_kg",
      label: "Capacidad",
      type: "number",
      required: true,
      unit: "kg",
      min: 1,
      max: 30,
    },
    {
      key: "load_type",
      label: "Tipo de carga",
      type: "select",
      options: ["Carga superior", "Carga frontal"],
    },
    { key: "inverter", label: "Inverter", type: "boolean" },
    { key: "model_code", label: "Código", type: "text", help: "Está en la placa." },
  ],
};

function Harness({ onChange }: { onChange: (key: string, value: unknown) => void }) {
  const [values, setValues] = useState<AttributeValues>({});
  return (
    <AttributeFields
      schema={schema}
      values={values}
      errors={{ capacity_kg: "Debe ser al menos 1." }}
      onChange={(key, value) => {
        setValues((v) => ({ ...v, [key]: value }));
        onChange(key, value);
      }}
    />
  );
}

describe("AttributeFields", () => {
  it("genera un control por campo según su tipo, con etiquetas y errores", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);

    const capacity = screen.getByRole("textbox", { name: /Capacidad/ });
    expect(capacity).toHaveAttribute("inputmode", "decimal");
    expect(capacity).toHaveAttribute("aria-invalid", "true");
    expect(capacity).toHaveAccessibleDescription("Debe ser al menos 1.");
    expect(screen.getByText("kg")).toBeInTheDocument();

    // Pocas opciones: fichas; booleano: Sí / No.
    await user.click(screen.getByRole("button", { name: "Carga frontal" }));
    expect(onChange).toHaveBeenCalledWith("load_type", "Carga frontal");
    await user.click(screen.getByRole("button", { name: "Sí" }));
    expect(onChange).toHaveBeenCalledWith("inverter", true);

    // Texto con ayuda; los opcionales lo dicen.
    const code = screen.getByRole("textbox", { name: /Código/ });
    expect(code).toHaveAccessibleDescription("Está en la placa.");
    expect(screen.getByText("Tipo de carga").parentElement).toHaveTextContent("(opcional)");

    await user.type(capacity, "8,5");
    expect(onChange).toHaveBeenLastCalledWith("capacity_kg", "8,5");
  });

  it("no pinta nada con una ficha vacía", () => {
    const { container } = render(
      <AttributeFields schema={{ fields: [] }} values={{}} errors={{}} onChange={() => {}} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
