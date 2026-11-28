import cloudinary from "../config/cloudinary.js";
import streamifier from "streamifier";

export function uploadToCloudinary(buffer, folder = "turfs") {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image"
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }
        resolve(result);
      }
    );

    streamifier.createReadStream(buffer).pipe(stream);
  });
}
