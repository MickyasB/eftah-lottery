import React, { useState, useRef, useCallback } from 'react';
import { uploadMediaFiles, resolveAssetUrl } from '../services/api';

const fileToBase64 = (file) => new Promise((resolve) => {
  if (file.type.startsWith('video/')) {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
    return;
  }

  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(url);
    const canvas = document.createElement('canvas');
    let { width, height } = img;
    const maxDim = 1200;

    if (width > maxDim || height > maxDim) {
      if (width > height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);
    resolve(canvas.toDataURL('image/jpeg', 0.82));
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  };
  img.src = url;
});

export default function MediaUpload({
  onUploadComplete,
  maxFiles = 5,
  label = 'Upload Images',
  allowVideo = false
}) {
  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef();

  const processFiles = useCallback(async (newFiles) => {
    const allowedImages = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    const allowedVideos = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-msvideo'];
    const allowed = allowVideo ? [...allowedImages, ...allowedVideos] : allowedImages;
    const valid = [...newFiles].filter(f => allowed.includes(f.type)).slice(0, maxFiles - files.length);
    if (!valid.length) return;

    const previews = valid.map(f => ({
      file: f,
      isVideo: f.type.startsWith('video/'),
      preview: URL.createObjectURL(f),
      url: null,
      uploading: true
    }));
    setFiles(prev => [...prev, ...previews]);

    let urls;
    try {
      const data = await uploadMediaFiles(valid);
      urls = data.urls;
    } catch {
      urls = await Promise.all(valid.map(f => fileToBase64(f)));
    }

    setFiles(prev => {
      const updated = [...prev];
      let urlIdx = 0;
      for (let i = 0; i < updated.length; i++) {
        if (updated[i].uploading) {
          updated[i] = { ...updated[i], uploading: false, url: urls[urlIdx++] };
        }
      }
      if (onUploadComplete) {
        onUploadComplete(updated.filter(f => f.url).map(f => f.url));
      }
      return updated;
    });
  }, [files.length, maxFiles, allowVideo, onUploadComplete]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    processFiles(e.dataTransfer.files);
  }, [processFiles]);

  const handleRemove = (idx) => {
    setFiles(prev => {
      const updated = prev.filter((_, i) => i !== idx);
      if (onUploadComplete) {
        onUploadComplete(updated.filter(f => f.url).map(f => f.url));
      }
      return updated;
    });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <label className="text-sm font-bold text-[#0F172A]">{label}</label>

      {files.length < maxFiles && (
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`relative flex flex-col items-center justify-center gap-2.5 border-2 border-dashed rounded-2xl py-7 px-4 cursor-pointer transition-all ${
            dragging
              ? 'border-[#0EA5E9] bg-[#E0F2FE]'
              : 'border-[#BAE6FD] bg-[#F8FBFF] hover:border-[#0EA5E9] hover:bg-[#E0F2FE]/60'
          }`}
        >
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#0284C7] flex items-center justify-center shadow-md shadow-sky-500/20">
            <span className="material-symbols-outlined text-white text-xl">cloud_upload</span>
          </div>
          <div className="text-center">
            <p className="font-bold text-[#0F172A] text-xs sm:text-sm">
              Drag &amp; drop or <span className="text-[#0284C7]">click to browse</span>
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              {allowVideo
                ? `JPG, PNG, WEBP, MP4, MOV · Up to ${maxFiles} file(s)`
                : `JPG, PNG, WEBP · Up to ${maxFiles} file(s)`}
            </p>
          </div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={allowVideo ? 'image/*,video/*' : 'image/*'}
            className="hidden"
            onChange={e => processFiles(e.target.files)}
          />
        </div>
      )}

      {files.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
          {files.map((f, idx) => (
            <div key={idx} className="relative group rounded-xl overflow-hidden bg-[#F0F7FF] aspect-square border border-[#BAE6FD]">
              {f.isVideo ? (
                <video
                  src={f.url ? resolveAssetUrl(f.url) : f.preview}
                  muted
                  autoPlay
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <img src={f.preview} alt="" className="w-full h-full object-cover" />
              )}

              {f.uploading && (
                <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
                  <span className="material-symbols-outlined text-white animate-spin text-2xl">progress_activity</span>
                </div>
              )}

              {f.url && !f.uploading && (
                <div className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-[#059669] flex items-center justify-center shadow">
                  <span className="material-symbols-outlined text-white text-xs">check</span>
                </div>
              )}

              {!f.uploading && (
                <button
                  type="button"
                  onClick={() => handleRemove(idx)}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/70 hover:bg-red-600 flex items-center justify-center transition-all"
                >
                  <span className="material-symbols-outlined text-white text-xs">close</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
