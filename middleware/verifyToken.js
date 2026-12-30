import { ObjectId } from "mongodb";
import { SessionCollection, usersCollection } from "../db/collection.js";

export const verifyToken = async (req, res, next) => {
  const authorization = req.headers.authorization;
  if (!authorization) {
    return res.status(401).json({ error: "Authorization Signature not found" });
  }
  const token = authorization.split(" ")[1];

  if (!token) {
    return res.status(401).json({ error: "Token not found" });
  }

  const session = await SessionCollection.findOne({ token });
  if (!session) {
    return res.status(401).json({ error: "Invalid token" });
  }

  const user = await usersCollection.findOne({
    _id: new ObjectId(session.userId),
  });
  if (!user) {
    return res.status(401).json({ error: "User not found" });
  }

  req.user = user;
  next();
};
