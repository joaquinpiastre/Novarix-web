// Subida directa al bucket desde el navegador (POST firmado), con progreso.
// La usan la Biblioteca y la pantalla de campañas (para subir un video nuevo).
export function postToBucket(url: string, fields: Record<string, string>, file: File, onProgress: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    form.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`El almacenamiento rechazó el archivo (${xhr.status}).`)));
    xhr.onerror = () => reject(new Error("Se cortó la conexión durante la subida."));
    xhr.send(form);
  });
}
