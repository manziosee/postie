/**
 * Hand-written translations for the sample letters, so the public demo can show them without sending anything to a model.
 * Only the English was written first. The app says where no native speaker has checked a translation yet.
 */
export const LANGUAGES = { fr: "French", es: "Spanish", pt: "Portuguese", id: "Indonesian", sw: "Swahili", rw: "Kinyarwanda" } as const;
export type Language = keyof typeof LANGUAGES;
export const isLanguage = (value: unknown): value is Language => typeof value === "string" && Object.hasOwn(LANGUAGES, value);

export const SAMPLE_TRANSLATIONS: Record<string, Record<Language, string>> = {
  "The clinic says your insurance has paid its part. That leaves $80 for you. They will send a final bill, so there is nothing to pay yet.": {
    fr: "La clinique indique que votre assurance a payé sa part. Il vous reste 80 $ à régler. Elle enverra une facture finale, donc vous n'avez rien à payer pour l'instant.",
    es: "La clínica dice que su seguro ya pagó su parte. Le quedan 80 $ por pagar. Le enviarán una factura final, así que todavía no hay nada que pagar.",
    pt: "A clínica diz que o seu seguro já pagou a parte dele. Faltam 80 $ para você pagar. Vão enviar uma conta final, por isso ainda não há nada a pagar.",
    id: "Klinik mengatakan asuransi Anda sudah membayar bagiannya. Sisanya $80 untuk Anda. Mereka akan mengirim tagihan akhir, jadi sekarang belum ada yang perlu dibayar.",
    sw: "Kliniki inasema bima yako imelipa sehemu yake. Umebaki na dola 80 za kulipa. Watatuma bili ya mwisho, kwa hiyo huna cha kulipa kwa sasa.",
    rw: "Ivuriro rivuga ko ubwishingizi bwawe bwishyuye uruhare rwabwo. Wowe usigaje kwishyura amadolari 80. Bazohereza fagitire ya nyuma, bityo nta cyo ugomba kwishyura ubu.",
  },
  "This is the final bill for your clinic visit. It asks for $140. That is more than the $80 in their earlier letter, and this letter does not explain why.": {
    fr: "C'est la facture finale de votre visite à la clinique. On vous demande 140 $. C'est plus que les 80 $ de leur lettre précédente, et cette lettre n'explique pas pourquoi.",
    es: "Esta es la factura final de su visita a la clínica. Le piden 140 $. Es más que los 80 $ de su carta anterior, y esta carta no explica por qué.",
    pt: "Esta é a conta final da sua consulta na clínica. Pedem 140 $. É mais do que os 80 $ da carta anterior, e esta carta não explica porquê.",
    id: "Ini tagihan akhir untuk kunjungan Anda ke klinik. Jumlahnya $140. Itu lebih besar dari $80 di surat mereka sebelumnya, dan surat ini tidak menjelaskan alasannya.",
    sw: "Hii ni bili ya mwisho ya ziara yako kliniki. Inadai dola 140. Ni zaidi ya dola 80 zilizo katika barua yao ya awali, na barua hii haielezi kwa nini.",
    rw: "Iyi ni fagitire ya nyuma y'igihe wagiye ku ivuriro. Basaba amadolari 140. Ararenga amadolari 80 yari mu ibaruwa yabo ya mbere, kandi iyi baruwa ntisobanura impamvu.",
  },
  "Ask the clinic why the amount changed before you pay": {
    fr: "Demandez à la clinique pourquoi le montant a changé avant de payer",
    es: "Pregunte a la clínica por qué cambió el importe antes de pagar",
    pt: "Pergunte à clínica por que o valor mudou antes de pagar",
    id: "Tanyakan kepada klinik mengapa jumlahnya berubah sebelum Anda membayar",
    sw: "Uliza kliniki kwa nini kiasi kimebadilika kabla ya kulipa",
    rw: "Baza ivuriro impamvu amafaranga yahindutse mbere yo kwishyura",
  },
  "Good news. The clinic checked and found a mistake. A $60 test was added to your bill by accident. You owe $80, as their first letter said.": {
    fr: "Bonne nouvelle. La clinique a vérifié et trouvé une erreur. Un examen de 60 $ avait été ajouté à votre facture par accident. Vous devez 80 $, comme l'indiquait leur première lettre.",
    es: "Buenas noticias. La clínica lo revisó y encontró un error. Añadieron por accidente una prueba de 60 $ a su factura. Usted debe 80 $, como decía su primera carta.",
    pt: "Boas notícias. A clínica verificou e encontrou um erro. Um exame de 60 $ foi incluído na sua conta por engano. Você deve 80 $, como dizia a primeira carta.",
    id: "Kabar baik. Klinik sudah memeriksa dan menemukan kesalahan. Tes seharga $60 tidak sengaja dimasukkan ke tagihan Anda. Anda berutang $80, seperti di surat pertama mereka.",
    sw: "Habari njema. Kliniki imekagua na kupata kosa. Kipimo cha dola 60 kiliongezwa kwenye bili yako kimakosa. Unadaiwa dola 80, kama barua yao ya kwanza ilivyosema.",
    rw: "Ni inkuru nziza. Ivuriro ryagenzuye risanga harimo ikosa. Ikizamini cy'amadolari 60 cyongewe kuri fagitire yawe ku bw'ikosa. Ugomba kwishyura amadolari 80, nk'uko ibaruwa yabo ya mbere yabivugaga.",
  },
  "Pay $80 when it suits you, then mark this as solved": {
    fr: "Payez 80 $ quand cela vous convient, puis marquez ce dossier comme réglé",
    es: "Pague los 80 $ cuando le convenga y luego marque este caso como resuelto",
    pt: "Pague os 80 $ quando for melhor para você e depois marque este caso como resolvido",
    id: "Bayar $80 saat Anda bisa, lalu tandai kasus ini sebagai selesai",
    sw: "Lipa dola 80 wakati unaokufaa, kisha weka alama kuwa limetatuliwa",
    rw: "Ishyura amadolari 80 igihe bikunogeye, hanyuma wemeze ko byakemutse",
  },
  "Your old landlord's office has your letter asking for the deposit back. They are checking the flat and promise an answer. You can wait for now.": {
    fr: "L'agence de votre ancien logement a reçu votre lettre demandant le remboursement de la caution. Elle vérifie l'appartement et promet une réponse. Vous pouvez attendre pour l'instant.",
    es: "La oficina de su antiguo casero recibió su carta en la que pide la devolución del depósito. Están revisando el piso y prometen responder. Por ahora puede esperar.",
    pt: "O escritório do seu antigo senhorio recebeu a sua carta a pedir a devolução do depósito. Estão a verificar o apartamento e prometem responder. Por agora, pode esperar.",
    id: "Kantor pemilik rumah lama Anda sudah menerima surat Anda yang meminta uang jaminan kembali. Mereka sedang memeriksa rumahnya dan berjanji akan menjawab. Untuk sekarang Anda bisa menunggu.",
    sw: "Ofisi ya mwenye nyumba wako wa zamani imepokea barua yako ya kuomba kurudishiwa amana. Wanakagua nyumba na wameahidi kujibu. Unaweza kusubiri kwa sasa.",
    rw: "Ibiro by'uwagukodeshaga byabonye ibaruwa yawe isaba gusubizwa ingwate. Barimo kugenzura inzu kandi basezeranyije kugusubiza. Ubu ushobora gutegereza.",
  },
  "Your resident card needs renewing. The office is missing two things: a recent photo and proof of your address. A bank statement or a utility bill works as proof.": {
    fr: "Votre carte de résident doit être renouvelée. Il manque deux choses au bureau : une photo récente et un justificatif de domicile. Un relevé bancaire ou une facture d'eau ou d'électricité convient.",
    es: "Hay que renovar su tarjeta de residente. A la oficina le faltan dos cosas: una foto reciente y un comprobante de su domicilio. Sirve un extracto bancario o una factura de luz o agua.",
    pt: "O seu cartão de residente precisa de ser renovado. Faltam duas coisas ao escritório: uma foto recente e um comprovativo de morada. Serve um extrato bancário ou uma conta de luz ou água.",
    id: "Kartu penduduk Anda perlu diperpanjang. Kantor masih kekurangan dua hal: foto terbaru dan bukti alamat Anda. Laporan bank atau tagihan listrik atau air bisa dipakai.",
    sw: "Kadi yako ya ukaazi inahitaji kufanywa upya. Ofisi inakosa vitu viwili: picha ya hivi karibuni na uthibitisho wa anwani yako. Taarifa ya benki au bili ya maji au umeme inafaa.",
    rw: "Ikarita yawe y'umuturage igomba kongererwa igihe. Ibiro birabura ibintu bibiri: ifoto ya vuba n'icyemeza aho utuye. Inyandiko ya banki, cyangwa fagitire y'amazi cyangwa y'amashanyarazi, irahagije.",
  },
  "Send one photo and one proof of address": {
    fr: "Envoyez une photo et un justificatif de domicile",
    es: "Envíe una foto y un comprobante de domicilio",
    pt: "Envie uma foto e um comprovativo de morada",
    id: "Kirim satu foto dan satu bukti alamat",
    sw: "Tuma picha moja na uthibitisho mmoja wa anwani",
    rw: "Ohereza ifoto imwe n'icyemeza kimwe cy'aho utuye",
  },
  "The water company read your meter wrongly and charged too much. They have already given the money back.": {
    fr: "La compagnie des eaux a mal relevé votre compteur et vous a trop facturé. Elle a déjà remboursé l'argent.",
    es: "La compañía del agua leyó mal su contador y le cobró de más. Ya le han devuelto el dinero.",
    pt: "A companhia da água leu mal o seu contador e cobrou a mais. Já devolveram o dinheiro.",
    id: "Perusahaan air salah membaca meteran Anda dan menagih terlalu banyak. Mereka sudah mengembalikan uangnya.",
    sw: "Kampuni ya maji ilisoma mita yako vibaya na kukutoza zaidi. Tayari wamerudisha pesa.",
    rw: "Ikigo cy'amazi cyasomye nabi mubazi yawe kikwishyuza menshi. Amafaranga bamaze kuyagusubiza.",
  },
  "This is very likely a scam. It tries to scare you into paying quickly with gift cards. Do not pay, and do not call the number on the letter.": {
    fr: "C'est très probablement une arnaque. On cherche à vous faire peur pour que vous payiez vite avec des cartes cadeaux. Ne payez pas et n'appelez pas le numéro indiqué dans la lettre.",
    es: "Es muy probable que sea una estafa. Intenta asustarle para que pague rápido con tarjetas de regalo. No pague y no llame al número de la carta.",
    pt: "É muito provável que seja um golpe. Tenta assustar você para que pague depressa com cartões-presente. Não pague e não ligue para o número da carta.",
    id: "Ini sangat mungkin penipuan. Surat ini menakut-nakuti Anda agar cepat membayar dengan kartu hadiah. Jangan bayar, dan jangan telepon nomor di surat itu.",
    sw: "Kuna uwezekano mkubwa kwamba huu ni utapeli. Barua inajaribu kukutisha ili ulipe haraka kwa kadi za zawadi. Usilipe, na usipige nambari iliyo kwenye barua.",
    rw: "Birashoboka cyane ko ari ubutekamutwe. Baragutera ubwoba ngo wishyure vuba ukoresheje amakarita y'impano. Ntiwishyure, kandi ntuhamagare nimero iri mu ibaruwa.",
  },
};
