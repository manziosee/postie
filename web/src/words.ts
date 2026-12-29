import { useLanguage } from "./components/Language.tsx";

/**
 * The menu, the dashboard and the Connect page in three more languages: French, Swahili, Kinyarwanda.
 * No native speaker has checked them yet. A phrase that is missing here stays in English.
 */
const WORDS: Record<string, [fr: string, sw: string, rw: string]> = {
  "Dashboard": ["Tableau de bord", "Dashibodi", "Imbonerahamwe"],
  "Post office": ["Bureau de poste", "Ofisi ya posta", "Iposita"],
  "Letters": ["Lettres", "Barua", "Amabaruwa"],
  "Dates": ["Dates", "Tarehe", "Amatariki"],
  "Diary": ["Journal", "Shajara", "Ikayi y'ibyakozwe"],
  "Ask Postie": ["Demander à Postie", "Muulize Postie", "Baza Postie"],
  "Scam check": ["Vérifier une arnaque", "Kagua ulaghai", "Suzuma uburiganya"],
  "Jobs": ["Emplois", "Kazi", "Akazi"],
  "Services": ["Services", "Huduma", "Serivisi"],
  "Money": ["Argent", "Pesa", "Amafaranga"],
  "Sunday letter": ["Lettre du dimanche", "Barua ya Jumapili", "Ibaruwa yo ku cyumweru"],
  "Ugly sweater": ["Pull moche", "Sweta mbaya", "Umupira usekeje"],
  "Connect email": ["Connecter l'e-mail", "Unganisha barua pepe", "Huza imeyili"],
  "Settings": ["Réglages", "Mipangilio", "Igenamiterere"],
  "How it works": ["Comment ça marche", "Jinsi inavyofanya kazi", "Uko bikora"],
  "Safety": ["Sécurité", "Usalama", "Umutekano"],
  "Your mail": ["Votre courrier", "Barua zako", "Ubutumwa bwawe"],
  "Boards": ["Tableaux", "Mbao", "Ibibaho"],
  "Manage": ["Gérer", "Simamia", "Gucunga"],
  "Website": ["Site web", "Tovuti", "Urubuga"],
  "Search": ["Rechercher", "Tafuta", "Shakisha"],
  "Talk to Postie": ["Parler à Postie", "Ongea na Postie", "Vugisha Postie"],
  "Log out": ["Se déconnecter", "Ondoka", "Sohoka"],
  "Notifications": ["Notifications", "Arifa", "Amakuru mashya"],
  "Mark all as read": ["Tout marquer comme lu", "Weka zote kuwa zimesomwa", "Byose byasomwe"],
  "Nothing new. Enjoy the quiet.": ["Rien de nouveau. Profitez du calme.", "Hakuna jipya. Furahia utulivu.", "Nta gishya. Ishimire umutuzo."],
  "Good morning": ["Bonjour", "Habari za asubuhi", "Mwaramutse"],
  "Good afternoon": ["Bon après-midi", "Habari za mchana", "Mwiriwe"],
  "Good evening": ["Bonsoir", "Habari za jioni", "Mwiriwe"],
  "Run the morning round": ["Lancer la tournée", "Anza mzunguko wa asubuhi", "Tangira uruzinduko rwa mu gitondo"],
  "Add a letter": ["Ajouter une lettre", "Ongeza barua", "Ongeraho ibaruwa"],
  "Need you": ["À faire", "Zinakuhitaji", "Biragutegereje"],
  "Waiting for them": ["En attente d'eux", "Tunawasubiri", "Dutegereje igisubizo cyabo"],
  "Letters explained": ["Lettres expliquées", "Barua zilizoelezwa", "Amabaruwa yasobanuwe"],
  "Money questioned": ["Montants contestés", "Pesa zilizohojiwa", "Amafaranga yabajijweho"],
  "To pay": ["À payer", "Za kulipa", "Ayo kwishyura"],
  "Your cases": ["Vos dossiers", "Kesi zako", "Dosiye zawe"],
  "Waiting": ["En attente", "Zinasubiri", "Bitegereje"],
  "All open": ["Tous ouverts", "Zote zilizo wazi", "Byose bifunguye"],
  "Letters by week": ["Lettres par semaine", "Barua kwa wiki", "Amabaruwa buri cyumweru"],
  "Next 7 days": ["7 prochains jours", "Siku 7 zijazo", "Iminsi 7 iri imbere"],
  "Postie's note": ["Le mot de Postie", "Ujumbe wa Postie", "Ubutumwa bwa Postie"],
  "Meetings and bookings": ["Rendez-vous et réservations", "Mikutano na nafasi", "Inama n'ibyo wabitse"],
  "Email": ["E-mail", "Barua pepe", "Imeyili"],
  "Ask": ["Demander", "Uliza", "Baza"],
  "Hear it": ["Écouter", "Sikiliza", "Umva"],
  "Get started": ["Pour commencer", "Anza hapa", "Tangira"],
  "How do you want to send things to Postie?": ["Comment voulez-vous envoyer vos messages à Postie ?", "Unataka kumtumia Postie ujumbe vipi?", "Urashaka koherereza Postie ubutumwa ute?"],
  "I'll send them myself": ["Je les envoie moi-même", "Nitatuma mwenyewe", "Nzabyoherereza ubwanjye"],
  "Forward a confusing email, like you would to a friend. The easiest way.": ["Transférez un e-mail compliqué, comme à un ami. Le plus simple.", "Sambaza barua pepe ngumu, kama kwa rafiki. Njia rahisi zaidi.", "Ohereza imeyili utumva, nk'uwohereza inshuti. Ni bwo buryo bworoshye."],
  "Do it for me automatically": ["Faites-le automatiquement", "Nifanyie kiotomatiki", "Bikorerwe byikoresheje"],
  "Set Gmail up once, on a computer. After that you do nothing.": ["Réglez Gmail une fois, sur un ordinateur. Ensuite, plus rien à faire.", "Weka Gmail mara moja kwenye kompyuta. Baadaye hufanyi chochote.", "Tegura Gmail inshuro imwe kuri mudasobwa. Nyuma nta kindi ukora."],
  "Ask someone to help me": ["Demander de l'aide à quelqu'un", "Mwombe mtu anisaidie", "Saba umuntu kumfasha"],
  "Send a simple guide to a son, a daughter or a friend.": ["Envoyez un guide simple à un enfant ou à un ami.", "Tuma mwongozo rahisi kwa mwanao au rafiki.", "Ohereza umwana wawe cyangwa inshuti amabwiriza yoroshye."],
  "Next": ["Suivant", "Endelea", "Komeza"],
  "Back": ["Retour", "Rudi", "Subira inyuma"],
  "Language": ["Langue", "Lugha", "Ururimi"],
};
const AT = { fr: 0, sw: 1, rw: 2 } as const;

/** Returns the phrase in the language the reader chose. */
export function useWords() {
  const lang = useLanguage();
  return (phrase: string) => (lang === "en" ? phrase : WORDS[phrase]?.[AT[lang]] ?? phrase);
}
