import type { BrandId } from "@/lib/branding";

export function fromDbBrand(brand: string | null | undefined): BrandId {
  if (brand === "TECHRECOIL" || brand === "techrecoil") return "techrecoil";
  return "book-to-roam";
}
