"use client";

import { SearchableSelect } from "./searchable-select";

export const DRC_CITIES = [
  "Bandundu",
  "Baraka",
  "Beni",
  "Boende",
  "Boma",
  "Bukavu",
  "Bunia",
  "Buta",
  "Butembo",
  "Gbadolite",
  "Gemena",
  "Goma",
  "Inongo",
  "Isiro",
  "Kabinda",
  "Kalemie",
  "Kamina",
  "Kananga",
  "Kenge",
  "Kikwit",
  "Kindu",
  "Kinshasa",
  "Kisangani",
  "Kolwezi",
  "Likasi",
  "Lisala",
  "Lubumbashi",
  "Lumumbaville",
  "Lusambo",
  "Matadi",
  "Mbandaka",
  "Mbuji-Mayi",
  "Mwene-Ditu",
  "Tshikapa",
  "Uvira",
  "Zongo"
];

interface CitySelectProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

export default function CitySelect({
  value,
  onChange,
  disabled = false,
  required = false,
  placeholder = "Sélectionner une ville",
  className = ""
}: CitySelectProps) {
  return <SearchableSelect
    label="Ville"
    value={value}
    onChange={onChange}
    options={DRC_CITIES.map((city) => ({ value: city, label: city }))}
    disabled={disabled}
    required={required}
    placeholder={placeholder}
    emptyMessage="Aucune ville trouvée"
    className={className}
  />;
}
