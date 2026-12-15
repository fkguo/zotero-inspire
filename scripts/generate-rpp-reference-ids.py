"""Write the INSPIRE IDs of references in a PDG edition's measurement listings."""

import json
from pathlib import Path
import re
import sqlite3
import sys


def main(database: Path, output: Path) -> None:
    with sqlite3.connect(database.resolve().as_uri() + "?mode=ro", uri=True) as connection:
        info = dict(connection.execute("SELECT name, value FROM pdginfo"))
        identifiers = connection.execute("""
            SELECT DISTINCT reference.inspire_id
            FROM pdgreference reference
            JOIN pdgmeasurement measurement ON measurement.pdgreference_id = reference.id
            WHERE reference.inspire_id IS NOT NULL
        """)
        recids = sorted({
            int(value) for (value,) in identifiers if re.fullmatch(r"[1-9][0-9]*", value)
        })
    if not recids:
        raise ValueError("No INSPIRE identifiers found in the PDG measurement listings")

    data = {
        "edition": int(info["edition"]),
        "source": f"https://pdg.lbl.gov/{info['edition']}/api/index.html",
        "release": info["data_release_timestamp"],
        "license": info["license"],
        "recids": recids,
    }
    output.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
