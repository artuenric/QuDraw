export type ComponentCategorySlug = "node";

export interface ComponentCatalogItem {
  slug: ComponentCategorySlug;
  name: string;
  categoryLabel: string;
  summary: string;
  specs: { label: string; value: string }[];
}

export const COMPONENT_CATALOG: Record<
  ComponentCategorySlug,
  ComponentCatalogItem
> = {
  node: {
    slug: "node",
    name: "Node",
    categoryLabel: "Nó Quântico",
    summary: "Unidade base de armazenamento e roteamento de qubits na rede.",
    specs: [
      { label: "Formato", value: "Paralelepípedo" },
      { label: "Identificador", value: "Átomo superior" },
      { label: "Acabamento", value: "Cinza-azulado" },
      { label: "Memória padrão", value: "4 slots" },
    ],
  },
};

export function getComponentCatalogItem(
  slug: string
): ComponentCatalogItem | null {
  if (slug in COMPONENT_CATALOG) {
    return COMPONENT_CATALOG[slug as ComponentCategorySlug];
  }
  return null;
}

export function listComponentCatalogItems(): ComponentCatalogItem[] {
  return Object.values(COMPONENT_CATALOG);
}
