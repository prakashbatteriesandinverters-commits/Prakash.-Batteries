import { createFileRoute } from "@tanstack/react-router";
import Invoice from "@/components/Invoice";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Prakash Battery & Inverters — Invoice" },
      { name: "description", content: "Editable GST invoice for Prakash Battery & Inverters." },
      { property: "og:title", content: "Prakash Battery & Inverters — Invoice" },
      { property: "og:description", content: "Editable GST invoice for Prakash Battery & Inverters." },
    ],
  }),
  component: Invoice,
});
