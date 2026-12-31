export const doctorProjection = {
  name: 1,
  intro: 1,
  emailVerified: 1,
  image: 1,
  role: 1,
  achievements: 1,
  bmdcCertificate: 1,
  bmdcRegistration: 1,
  degreeCertificates: 1,
  degrees: 1,
  experienceYears: 1,
  experiences: 1,
  gender: 1,
  identityDocument: 1,
  profileVisibility: 1,
  qualifications: 1,
  speciality: 1,
  subSpeciality: 1,
  verificationStatus: 1,
  tags: 1,
};

const searchableFields = [
  "name",
  "image",
  "achievements",
  "bmdcCertificate",
  "bmdcRegistration",
  "degreeCertificates",
  "degrees",
  "experienceYears",
  "experiences",
  "gender",
  "identityDocument",
  "profileVisibility",
  "qualifications",
  "speciality",
  "subSpeciality",
  "verificationStatus",
  "tags",
];

export async function getDoctors(
  collection,
  { search, specialty, availability, sort } = {},
  { projection = doctorProjection, limit } = {}
) {
  const query = { role: "doctor" };

  if (search) {
    query.$or = searchableFields.map((field) => ({
      [field]: { $regex: search, $options: "i" },
    }));
  }

  if (specialty) {
    query.speciality = specialty;
  }

  if (availability) {
    query.availability = availability;
  }

  const sortOptions = sort === "most_reviews" ? { reviewCount: -1 } : {};
  let cursor = collection
    .find(query, { projection })
    .sort(sortOptions);

  if (limit) {
    cursor = cursor.limit(limit);
  }

  return cursor.toArray();
}
