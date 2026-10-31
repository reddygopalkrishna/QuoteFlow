export const supportedLanguages = [
  { name: "English", code: "en-IN" },
  { name: "Assamese", code: "as-IN" },
  { name: "Bengali", code: "bn-IN" },
  { name: "Bodo", code: "brx-IN" },
  { name: "Dogri", code: "doi-IN" },
  { name: "Gujarati", code: "gu-IN" },
  { name: "Hindi", code: "hi-IN" },
  { name: "Kannada", code: "kn-IN" },
  { name: "Kashmiri", code: "ks-IN" },
  { name: "Konkani", code: "kok-IN" },
  { name: "Maithili", code: "mai-IN" },
  { name: "Malayalam", code: "ml-IN" },
  { name: "Manipuri", code: "mni-IN" },
  { name: "Marathi", code: "mr-IN" },
  { name: "Nepali", code: "ne-IN" },
  { name: "Odia", code: "od-IN" },
  { name: "Punjabi", code: "pa-IN" },
  { name: "Sanskrit", code: "sa-IN" },
  { name: "Santali", code: "sat-IN" },
  { name: "Sindhi", code: "sd-IN" },
  { name: "Tamil", code: "ta-IN" },
  { name: "Telugu", code: "te-IN" },
  { name: "Urdu", code: "ur-IN" },
] as const;

export function languageCode(name: string) {
  return supportedLanguages.find((language) => language.name === name)?.code ?? "en-IN";
}

export function languageName(code: string) {
  return supportedLanguages.find((language) => language.code === code)?.name ?? "English";
}
