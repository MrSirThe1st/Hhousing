import { z } from "zod";
import type { ApiResult } from "../api-result.types";
import type {
  CreateOrganizationInput,
  CreatePropertyInput,
  CreateUnitInput,
  UpdateOrganizationInput
} from "./organization-property-unit.types";

const nonEmptyText = z.string().trim().min(1);
const positiveNumber = z.number().finite().positive();
const nonNegativeNumber = z.number().finite().min(0);
const optionalWholeNumber = z.number().int().min(0).nullable().optional();
const optionalDecimalNumber = z.number().finite().min(0).nullable().optional();
const textList = z.array(nonEmptyText).max(32);

const createOrganizationSchema = z.object({
  name: nonEmptyText
});

const optionalTrimmedText = z.string().trim().nullable().optional().transform((value) => {
  if (value === undefined || value === null) {
    return value ?? null;
  }

  return value.length === 0 ? null : value;
});

const optionalUrl = z.union([z.literal(""), z.null(), z.string().trim().transform((v) => {
  if (!v || v === "") return null;
  // Auto-prepend https:// if no protocol
  if (!/^https?:\/\//.test(v)) {
    return `https://${v}`;
  }
  return v;
}).pipe(z.string().url("Must be a valid URL"))]).optional()
  .transform((value) => value === undefined || value === "" || value === null ? null : value);

const optionalEmail = z.union([z.literal(""), z.null(), z.string().trim().email("Must be a valid email like user@example.com")]).optional()
  .transform((value) => value === undefined || value === "" ? null : value);

const updateOrganizationSchema = z.object({
  name: nonEmptyText,
  logoUrl: optionalUrl,
  contactEmail: optionalEmail,
  contactPhone: optionalTrimmedText,
  contactWhatsapp: optionalTrimmedText,
  websiteUrl: optionalUrl,
  address: optionalTrimmedText,
  emailSignature: optionalTrimmedText,
  registrationNumber: optionalTrimmedText,
  vatNumber: optionalTrimmedText,
  capital: optionalTrimmedText,
  country: optionalTrimmedText,
  city: optionalTrimmedText,
  state: optionalTrimmedText,
  zipCode: optionalTrimmedText
});

const createPropertyUnitTemplateSchema = z.object({
  monthlyRentAmount: positiveNumber,
  depositAmount: nonNegativeNumber,
  currencyCode: nonEmptyText,
  bedroomCount: optionalWholeNumber,
  bathroomCount: optionalDecimalNumber,
  sizeSqm: optionalDecimalNumber.refine((value) => value === undefined || value === null || value > 0, {
    message: "sizeSqm must be greater than 0"
  }),
  amenities: textList.optional(),
  features: textList.optional(),
  floors: z.array(z.number().int().min(0).max(999)).min(1).max(200).optional(),
  unitCount: z.number().int().min(1).max(200).optional(),
  useClass: z.enum(["residential", "retail"]).optional().default("residential")
});

const createPropertyUnitGroupSchema = z.object({
  useClass: z.enum(["residential", "retail"]),
  unitCount: z.number().int().min(1).max(200),
  monthlyRentAmount: positiveNumber,
  depositAmount: nonNegativeNumber,
  currencyCode: nonEmptyText,
  sizeSqm: z.number().finite().positive(),
  floorLabel: z.string().trim().min(1).max(40).optional(),
  floorNumber: z.number().int().min(0).max(999).optional(),
  bedroomCount: optionalWholeNumber,
  bathroomCount: optionalDecimalNumber,
  amenities: textList.optional(),
  features: textList.optional()
});

const createPropertySchema = z.object({
  organizationId: nonEmptyText,
  name: nonEmptyText,
  address: nonEmptyText,
  city: nonEmptyText,
  countryCode: nonEmptyText,
  ownerId: nonEmptyText,
  propertyType: z.enum(["single_unit", "multi_unit"]),
  useClass: z.enum(["residential", "mixed_use"]).optional().default("residential"),
  upperFloorCount: z.number().int().min(0).max(999).optional(),
  yearBuilt: z.number().int().min(1800).max(2200).nullable().optional(),
  photoUrls: z.array(nonEmptyText).max(20).optional(),
  unitTemplate: createPropertyUnitTemplateSchema.optional(),
  unitTemplates: z.array(createPropertyUnitGroupSchema).min(1).max(200).optional()
}).superRefine((value, context) => {
  const unitGroups = value.unitTemplates ?? [];
  const hasUnitGroups = unitGroups.length > 0;
  const upper = value.upperFloorCount;
  const floors = value.unitTemplate?.floors;
  const invalid = upper === undefined
    ? floors !== undefined || unitGroups.some(group => group.floorNumber !== undefined || !group.floorLabel)
    : value.propertyType !== "multi_unit" || (hasUnitGroups
      ? !!value.unitTemplate || unitGroups.some(group => group.floorNumber === undefined || group.floorNumber > upper)
      : !floors || new Set(floors).size !== floors.length || floors.some(floor => floor > upper)
        || floors.length * (value.unitTemplate?.unitCount ?? 1) > 200);
  if (invalid) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["upperFloorCount"], message: "Répartition des étages invalide ou limite de 200 unités dépassée." });
    return;
  }

  if (value.propertyType === "single_unit") {
    if (hasUnitGroups) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "unitTemplates are only allowed for mixed-use multi-unit properties",
        path: ["unitTemplates"]
      });
    }

    if (!value.unitTemplate) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "unitTemplate is required",
        path: ["unitTemplate"]
      });
      return;
    }

    if (value.unitTemplate.unitCount !== undefined && value.unitTemplate.unitCount !== 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "unitCount must be 1 for single_unit properties",
        path: ["unitTemplate", "unitCount"]
      });
    }
    return;
  }

  if (hasUnitGroups) {
    if (value.useClass !== "mixed_use") {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "unitTemplates require a mixed_use property",
        path: ["useClass"]
      });
    }

    const totalUnits = unitGroups.reduce((sum, group) => sum + group.unitCount, 0);
    if (totalUnits < 1 || totalUnits > 200) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "unitTemplates must create between 1 and 200 units",
        path: ["unitTemplates"]
      });
    }

    const hasResidential = unitGroups.some((group) => group.useClass === "residential");
    const hasRetail = unitGroups.some((group) => group.useClass === "retail");
    if (!hasResidential || !hasRetail) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "mixed-use properties require residential and retail unit groups",
        path: ["unitTemplates"]
      });
    }
    return;
  }

  if (!value.unitTemplate) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "unitTemplate is required",
      path: ["unitTemplate"]
    });
    return;
  }

  if ((value.unitTemplate.unitCount ?? 0) < 1) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "unitCount is required for multi_unit properties",
      path: ["unitTemplate", "unitCount"]
    });
  }
});

const createUnitSchema = z.object({
  organizationId: nonEmptyText,
  propertyId: nonEmptyText,
  unitNumber: nonEmptyText,
  monthlyRentAmount: positiveNumber,
  depositAmount: nonNegativeNumber.optional(),
  currencyCode: nonEmptyText,
  bedroomCount: optionalWholeNumber,
  bathroomCount: optionalDecimalNumber,
  sizeSqm: optionalDecimalNumber.refine((value) => value === undefined || value === null || value > 0, {
    message: "sizeSqm must be greater than 0"
  }),
  amenities: textList.optional(),
  features: textList.optional(),
  useClass: z.enum(["residential", "retail"]).optional().default("residential")
});

function mapZodError(error: z.ZodError): ApiResult<never> {
  const issue = error.issues[0];
  const fieldPath = issue?.path?.length ? issue.path.join(".") : "input";
  const message = issue?.message ?? "Invalid input";
  return {
    success: false,
    code: "VALIDATION_ERROR",
    error: fieldPath ? `${fieldPath}: ${message}` : message
  };
}

export function parseCreateOrganizationInput(input: unknown): ApiResult<CreateOrganizationInput> {
  const parsed = createOrganizationSchema.safeParse(input);
  if (!parsed.success) {
    return mapZodError(parsed.error);
  }

  return { success: true, data: parsed.data };
}

export function parseUpdateOrganizationInput(input: unknown): ApiResult<UpdateOrganizationInput> {
  const parsed = updateOrganizationSchema.safeParse(input);
  if (!parsed.success) {
    return mapZodError(parsed.error);
  }

  return { success: true, data: parsed.data };
}

export function parseCreatePropertyInput(input: unknown): ApiResult<CreatePropertyInput> {
  const parsed = createPropertySchema.safeParse(input);
  if (!parsed.success) {
    return mapZodError(parsed.error);
  }

  return { success: true, data: parsed.data };
}

export function parseCreateUnitInput(input: unknown): ApiResult<CreateUnitInput> {
  const parsed = createUnitSchema.safeParse(input);
  if (!parsed.success) {
    return mapZodError(parsed.error);
  }

  return { success: true, data: parsed.data };
}
