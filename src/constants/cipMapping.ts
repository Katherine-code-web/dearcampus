// Maps the user-facing field-of-study labels to one or more CIP code prefixes
// in the College Scorecard `field_of_study` table. Match in SQL using
// `cip_code LIKE 'XX%'` (or PostgREST `cip_code.like.XX*`) so we capture every
// sub-program under that family.

export const CIP_MAPPING: Record<string, string[]> = {
  "Business/Management & MBA": [
    "52",
    "52.01",
    "52.02",
    "52.03",
    "52.08",
    "52.12",
    "52.14",
    "52.27",
  ],
  "Computer Science & Engineering": [
    "11",
    "11.01",
    "11.07",
    "14.09",
    "14.10",
    "14.19",
    "14.01",
  ],
  // Aliases we use in profile selectors:
  "Computer Science & IT": ["11", "11.01", "11.07"],
  "Engineering": ["14", "14.01", "14.09", "14.10", "14.19"],

  Economics: ["45.06"],
  "Pre-Med / Biology": ["26.01", "51.14", "26"],
  "Biology & Life Sciences": ["26", "26.01"],
  Psychology: ["42.01", "42.27", "42"],
  "Communications & Media": ["09.01", "09.04", "09.07"],
  "Communication & Media": ["09.01", "09.04", "09.07"],
  "Political Science & Law": ["45.10", "22.01"],
  "Law & Legal Studies": ["22.01", "22"],
  "Mathematics & Statistics": ["27.01", "27.05", "27"],
  "Arts & Design": ["50.01", "50.04", "50.07"],
  "Visual & Performing Arts": ["50", "50.01", "50.04", "50.07"],
  Education: ["13.01", "13.12"],
  "Education & Teaching": ["13", "13.01", "13.12"],
  "Nursing & Health Sciences": ["51.38", "51"],
  "Medicine/Nursing & Health": ["51", "51.38", "51.14"],
  "International Relations": ["45.09"],
  "Social Sciences": ["45", "45.06", "45.09", "45.10"],
};
