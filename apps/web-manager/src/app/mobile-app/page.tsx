"use client";

import Image from "next/image";
import Link from "next/link";

import { TenantDownloads } from "@/components/tenant-downloads";

export default function MobileAppPage(): React.ReactElement {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="mb-10 text-center">
          <Link href="/" className="inline-flex flex-col items-center gap-3" aria-label="Mon Espace">
            <Image
              src="/brand/mon-espace-logo.png"
              alt="Mon Espace"
              width={96}
              height={142}
              className="h-24 w-auto object-contain"
              priority
            />
            <span className="text-2xl font-semibold tracking-tight text-[#010a19]">Mon Espace</span>
          </Link>
          <p className="mx-auto mt-2 max-w-xs text-sm text-gray-600">
            Application locataire
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
          <div className="mb-6 text-center">
            <h1 className="mb-2 text-2xl font-semibold text-[#010a19]">Application mobile requise</h1>
            <p className="text-gray-600">
              Les locataires utilisent l&apos;application mobile Mon Espace pour gérer leur bail, payer
              le loyer et communiquer avec leur gestionnaire.
            </p>
          </div>

          <div className="mb-6 space-y-4">
            <div className="flex items-start gap-3 rounded-lg bg-gray-50 p-4">
              <div className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-[#0063fe]">
                <svg className="h-3 w-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <p className="font-medium text-[#010a19]">Consultez votre bail</p>
                <p className="text-sm text-gray-600">Détails du logement, dates, contacts</p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg bg-gray-50 p-4">
              <div className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-[#0063fe]">
                <svg className="h-3 w-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <p className="font-medium text-[#010a19]">Payez votre loyer</p>
                <p className="text-sm text-gray-600">Mobile money, carte bancaire, suivi des paiements</p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg bg-gray-50 p-4">
              <div className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-[#0063fe]">
                <svg className="h-3 w-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <p className="font-medium text-[#010a19]">Signalez un problème</p>
                <p className="text-sm text-gray-600">Demandes de maintenance avec photos et suivi</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <TenantDownloads />
          </div>

          <p className="mt-6 text-center text-sm text-gray-500">
            Vous avez déjà l&apos;application ?{" "}
            <a
              href="hhousing-tenant://login"
              className="font-semibold text-[#0063fe] hover:text-[#0052d4]"
            >
              Ouvrir Mon Espace
            </a>
          </p>
        </div>
      </div>
    </main>
  );
}
