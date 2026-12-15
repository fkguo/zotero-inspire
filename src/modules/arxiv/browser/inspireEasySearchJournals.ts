// Journal names used in INSPIRE publication records. Some older records use
// the full Nature journal names, so search both indexed spellings.
const additionalJournalNames: Record<string, readonly string[]> = {
  Nature: ["Nature"],
  "Nature Physics": ["Nature Phys.", "Nature Physics"],
  "Nature Communications": ["Nature Commun.", "Nature Communications"],
  "Nature Reviews Physics": ["Nature Rev.Phys."],
  "Communications Physics": ["Commun.Phys."],
  Science: ["Science"],
  "Science Advances": ["Sci.Adv."],
  "Science Bulletin": ["Sci.Bull."],
  "Chinese Physics C": ["Chin.Phys.C"],
  "Physical Review Research": ["Phys.Rev.Res."],
  "SciPost Physics": ["SciPost Phys."],
  PTEP: ["PTEP"],
};

export function inspireJournalNames(journal: string): readonly string[] {
  const normalized = journal.toLowerCase();
  for (const [title, names] of Object.entries(additionalJournalNames)) {
    if (
      title.toLowerCase() === normalized ||
      names.some((name) => name.toLowerCase() === normalized)
    ) {
      return names;
    }
  }
  return [journal];
}

// Includes the journal choices from the June 2011 SLAC SPIRES Easy Search form.
const journalNames = [
  ...Object.keys(additionalJournalNames),
  "ACTA PHYS. AUSTR.",
  "Acta Phys.Polon.",
  "ANN. POINCARE",
  "ANN. PHYS. (N.Y.)",
  "ASTROPART. PHYS.",
  "ASTROPHYS. J.",
  "CAN. J. PHYS.",
  "CLASS. QUANT. GRAV.",
  "COMM. NUCL. PART. PHYS.",
  "COMMUN. MATH. PHYS.",
  "COMMUN. THEOR. PHYS.",
  "COMPUT. PHYS. COMMUN.",
  "CZECH. J. PHYS.",
  "EUROPHYS. LETT.",
  "Eur.Phys.J.",
  "FEW BODY SYST.",
  "FIZ. ELEM. CHAST. AT. YADRA",
  "FIZIKA",
  "FORTSCHR. PHYS.",
  "FOUND. PHYS.",
  "GEN. REL. GRAV.",
  "HADRONIC J.",
  "HELV. PHYS. ACTA",
  "HIGH ENERGY PHYS. NUCL. PHYS.",
  "IEEE TRANS. MAGNETICS",
  "IEEE TRANS. NUCL. SCI.",
  "INSTRUM. EXP. TECH.",
  "INT. J. MOD. PHYS.",
  "INT. J. THEOR. PHYS.",
  "JCAP",
  "JHEP",
  "J.Math.Phys.",
  "J. PHYS. - A -",
  "J. PHYS. - G -",
  "J. PHYS. SOC. JAP.",
  "JETP LETT.",
  "LETT. MATH. PHYS.",
  "LETT. NUOVO CIM.",
  "LIVING REV. REL.",
  "MOD. PHYS. LETT.",
  "MON. NOT. ROYAL ASTRON. SOC.",
  "New J.Phys.",
  "Nucl.Instrum.Meth.",
  "Nucl.Phys.",
  "Nucl.Phys.B Proc.Suppl.",
  "NUOVO CIM.",
  "PART. ACCEL.",
  "PHYS. ATOM. NUCL.",
  "Phys.Lett.",
  "Phys.Rept.",
  "Phys.Rev.",
  "Phys.Rev.Lett.",
  "PHYS. SCRIPTA",
  "PHYSICA",
  "PISMA ZH. EKSP. TEOR. FIZ.",
  "PRAMANA",
  "Prog.Part.Nucl.Phys.",
  "PROG. THEOR. PHYS.",
  "REPT. MATH. PHYS.",
  "Rept.Prog.Phys.",
  "Rev.Mod.Phys.",
  "REV. SCI. INSTRUM.",
  "RIV. NUOVO CIM.",
  "RUSS. PHYS. J. (SOV. PHYS. J.)",
  "SOV. J. NUCL. PHYS.",
  "SOV. PHYS. JETP",
  "TEOR. MAT. FIZ.",
  "THEOR. MATH. PHYS.",
  "YAD. FIZ.",
  "Z. PHYS.",
  "ZH. EKSP. TEOR. FIZ.",
];

const journalAcronyms = new Set(["IEEE", "JCAP", "JETP", "JHEP", "PTEP"]);
const compareJournalLabels = new Intl.Collator("en", {
  sensitivity: "base",
  ignorePunctuation: true,
}).compare;

export const easySearchJournalOptions = journalNames
  .map((name) => {
    const label =
      name === name.toUpperCase()
        ? name.replace(/[A-Z]+/g, (word) =>
            journalAcronyms.has(word)
              ? word
              : word[0] + word.slice(1).toLowerCase(),
          )
        : name;
    return [name, label] as const;
  })
  .sort(([, left], [, right]) => compareJournalLabels(left, right));
