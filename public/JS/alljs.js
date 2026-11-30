// Compatibilité : utiliser les mêmes chargeurs et protections que l'entrée principale.
import("./bootstrap.js?v=2026-10-27-security-2").catch(error => console.error("Chargement impossible", error));
