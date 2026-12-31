import { ObjectId } from "mongodb";

const approvedStatuses = ["approved", "verified"];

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
  const query = {
    role: "doctor",
    verificationStatus: { $in: approvedStatuses },
  };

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

export async function getDoctorById(usersCollection, doctorId) {
  return usersCollection.findOne(
    {
      _id: new ObjectId(doctorId),
      role: "doctor",
      verificationStatus: { $in: approvedStatuses },
    },
    {
      projection: {
        name: 1,
        intro: 1,
        image: 1,
        role: 1,
        achievements: 1,
        degrees: 1,
        experienceYears: 1,
        experiences: 1,
        gender: 1,
        profileVisibility: 1,
        qualifications: 1,
        speciality: 1,
        subSpeciality: 1,
        verificationStatus: 1,
        tags: 1,
      },
    }
  );
}

export async function getDoctorSettings(settingsCollection, userId) {
  const objectId = new ObjectId(userId);
  return settingsCollection.findOne({
    $or: [{ userId: objectId }, { userId }],
  });
}

export async function getDoctorSchedule(scheduleCollection, userId) {
  const objectId = new ObjectId(userId);
  return scheduleCollection.findOne({
    $or: [{ userId: objectId }, { userId }],
  });
}

function stripRecordMetadata(record) {
  if (!record) {
    return null;
  }
  const { _id, userId, createdAt, updatedAt, ...data } = record;
  return data;
}

export async function getDoctorApiContext(
  usersCollection,
  settingsCollection,
  scheduleCollection,
  limit = 20
) {
  const doctors = await getDoctors(
    usersCollection,
    {},
    {
      projection: {
        name: 1,
        intro: 1,
        degrees: 1,
        experienceYears: 1,
        qualifications: 1,
        speciality: 1,
        subSpeciality: 1,
        verificationStatus: 1,
        tags: 1,
        availability: 1,
      },
      limit,
    }
  );
  const doctorIds = doctors.map((doctor) => doctor._id);
  if (doctorIds.length === 0) {
    return [];
  }

  const userIds = doctorIds.flatMap((id) => [id, id.toString()]);
  const [settings, schedules] = await Promise.all([
    settingsCollection.find({ userId: { $in: userIds } }).toArray(),
    scheduleCollection.find({ userId: { $in: userIds } }).toArray(),
  ]);
  const settingsByUserId = new Map(
    settings.map((record) => [String(record.userId), stripRecordMetadata(record)])
  );
  const schedulesByUserId = new Map(
    schedules.map((record) => [String(record.userId), stripRecordMetadata(record)])
  );

  return doctors.map(({ _id, ...profile }) => {
    const doctorId = _id.toString();
    return {
      doctorId,
      ...profile,
      settings: settingsByUserId.get(doctorId) ?? null,
      schedule: schedulesByUserId.get(doctorId) ?? null,
    };
  });
}
