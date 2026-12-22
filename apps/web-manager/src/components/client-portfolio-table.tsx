"use client";

import Link from "next/link";
import type { Property } from "@hhousing/domain";

interface ClientPortfolioProperty {
  property: Property;
  unitCount: number;
  occupiedUnitCount: number;
}

interface ClientPortfolioTableProps {
  currentClientId: string;
  properties: ClientPortfolioProperty[];
}

export default function ClientPortfolioTable({
  currentClientId,
  properties
}: ClientPortfolioTableProps): React.ReactElement {
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Link
          href={`/dashboard/clients/${currentClientId}/assign`}
          className="hh-btn hh-btn-outline"
        >
          Gerer les affectations
        </Link>
      </div>

      {properties.length === 0 ? (
        <div className="hh-card text-sm text-gray-500">
          Aucun bien géré n&apos;est encore rattaché à ce client.
        </div>
      ) : (
        <div className="hh-table-frame overflow-x-auto">
          <table className="hh-table">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3">Propriété</th>
                <th className="px-4 py-3">Ville</th>
                <th className="hh-number px-4 py-3">Logements</th>
                <th className="hh-number px-4 py-3">Occupées</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {properties.map((item) => (
                <tr key={item.property.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-[#010a19]">
                    <Link href={`/dashboard/properties/${item.property.id}`} className="transition hover:text-[#0063fe] hover:underline">
                      {item.property.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{item.property.city}</td>
                  <td className="hh-number px-4 py-3 text-gray-600">{item.unitCount}</td>
                  <td className="hh-number px-4 py-3 text-gray-600">{item.occupiedUnitCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}