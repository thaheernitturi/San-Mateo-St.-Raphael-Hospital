import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

function signToken(user) {
  return jwt.sign(
    { userId: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

function formatUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    specialization: user.specialization,
    thresholds: user.thresholds,
  };
}

export async function signup(req, res, next) {
  try {
    const { name, email, password, role, specialization } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      return res.status(409).json({ message: "Account with this email already exists" });
    }

    const safeRole = role === "doctor" ? "doctor" : "patient";
    const passwordHash = await bcrypt.hash(String(password), 10);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: safeRole,
      specialization: safeRole === "doctor" ? specialization || "Internal Medicine" : "",
    });

    const token = signToken(user);

    return res.status(201).json({
      token,
      user: formatUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    const storedHash = user?.passwordHash || user?.password;
    if (!user || !storedHash) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const isMatch = storedHash.startsWith("$2")
      ? await bcrypt.compare(String(password), storedHash)
      : String(password) === storedHash;

    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (!user.passwordHash && storedHash.startsWith("$2")) {
      user.passwordHash = storedHash;
      await user.save();
    }

    const token = signToken(user);

    return res.status(200).json({
      token,
      user: formatUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user.userId).lean();
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    return res.status(200).json({ user: formatUser(user) });
  } catch (error) {
    next(error);
  }
}