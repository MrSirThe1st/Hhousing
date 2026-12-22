"use client";

import UiIcon from "./ui-icon";
import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from "react";

type FileUploadProps = Pick<ComponentPropsWithoutRef<"input">, "accept" | "multiple" | "disabled" | "required" | "onChange"> & {
  label: string;
  selection: File | File[] | null;
  preview?: boolean;
  /** The listing editor owns its gallery thumbnails and removal actions. */
  externalGallery?: boolean;
};

function Thumbnail({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const source = URL.createObjectURL(file);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [file]);
  return url ? <img src={url} alt="" className="size-10 shrink-0 rounded-md object-cover" /> : null;
}

export default function FileUpload({ label, selection, preview, externalGallery, ...props }: FileUploadProps) {
  const input = useRef<HTMLInputElement>(null);
  const files = Array.isArray(selection) ? selection : selection ? [selection] : [];

  useEffect(() => {
    if (!files.length && input.current) input.current.value = "";
  }, [files.length]);

  function remove(index: number) {
    const field = input.current!;
    if (files.length === 1) field.value = "";
    else {
      const remaining = new DataTransfer();
      files.forEach((file, position) => { if (position !== index) remaining.items.add(file); });
      field.files = remaining.files;
    }
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }

  return (
    <span className="hh-upload block min-w-0 space-y-2 text-sm font-normal">
      <span className="hh-upload-trigger">
        <UiIcon name="upload" />
        {props.multiple ? "Choisir des fichiers" : files.length ? "Remplacer le fichier" : "Choisir un fichier"}
        <input {...props} type="file" ref={input} aria-label={label}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed" />
      </span>
      <span aria-live="polite" className="block space-y-1">
        {files.map((file, index) => (
          <span key={index} className="flex min-w-0 items-center gap-2">
            {preview && file.type.startsWith("image/") && <Thumbnail file={file} />}
            <span className="min-w-0 flex-1 truncate" title={file.name}>{file.name}</span>
            {!externalGallery && (
              <button type="button" disabled={props.disabled} aria-label={`Retirer ${file.name}`}
                className="shrink-0 text-sm font-medium text-red-600 hover:underline disabled:opacity-50"
                onClick={() => remove(index)}>Retirer</button>
            )}
          </span>
        ))}
      </span>
    </span>
  );
}
