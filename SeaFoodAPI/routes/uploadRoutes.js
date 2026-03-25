// routes/uploadRoutes.js
import express from "express";
import { upload } from "../middleware/upload.js";
import cloudinary from "../config/cloudinary.js";

const router = express.Router();

// Helper: upload buffer lên Cloudinary
const uploadBufferToCloudinary = (fileBuffer, folder = "SeaFood") => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,            // 👉 tất cả ảnh nằm trong folder SeaFood
        resource_type: "image",
      },
      (error, result) => {
        if (error) {
          console.error("Cloudinary upload error:", error);
          return reject(error);
        }
        console.log("Cloudinary upload success:", result.secure_url);
        resolve(result);
      }
    );

    stream.end(fileBuffer);
  });
};

// POST /api/upload
router.post("/", upload.single("image"), async (req, res) => {
  try {
    console.log("Upload route hit. file:", req.file);

    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    // 📤 Upload buffer lên Cloudinary
    const result = await uploadBufferToCloudinary(req.file.buffer, "SeaFood");

    // Trả về URL Cloudinary nhưng vẫn dùng key imageUrl
    const imageUrl = result.secure_url;

    return res.json({ imageUrl });
  } catch (err) {
    console.error("Upload error:", err);
    return res.status(500).json({ message: "Upload failed" });
  }
});

export default router;
