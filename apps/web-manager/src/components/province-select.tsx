"use client";

import { SearchableSelect } from "./searchable-select";

export const DRC_PROVINCES = [
  "Bas-Uele",
  "Équateur",
  "Haut-Katanga",
  "Haut-Lomami",
  "Haut-Uele",
  "Ituri",
  "Kasaï",
  "Kasaï-Central",
  "Kasaï-Oriental",
  "Kinshasa",
  "Kongo-Central",
  "Kwango",
  "Kwilu",
  "Lomami",
  "Lualaba",
  "Mai-Ndombe",
  "Maniema",
  "Mongala",
  "Nord-Kivu",
  "Nord-Ubangi",
  "Sankuru",
  "Sud-Kivu",
  "Sud-Ubangi",
  "Tanganyika",
  "Tshopo",
  "Tshuapa"
];

interface ProvinceSelectProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

export default function ProvinceSelect({
  value,
  onChange,
  disabled = false,
  required = false,
  placeholder = "Sélectionner une province",
  className = ""
}: ProvinceSelectProps) {
  return <SearchableSelect
    label="Province"
    value={value}
    onChange={onChange}
    options={DRC_PROVINCES.map((province) => ({ value: province, label: province }))}
    disabled={disabled}
    required={required}
    placeholder={placeholder}
    emptyMessage="Aucune province trouvée"
    className={className}
  />;
}
