"""
Reproducible exploratory inspection script for the Colombian Student Exam Records dataset.
Reads directly from ml-service/datasets/Colombian Student Exam Records (High school & University)-1.zip
without modifying or deleting any original records.
"""

import json
import zipfile
from pathlib import Path
import numpy as np
import pandas as pd

DATASET_ZIP = (
    Path(__file__).resolve().parents[1]
    / "datasets"
    / "Colombian Student Exam Records (High school & University)-1.zip"
)
CSV_MEMBER = "Colombian Student Exam Records (High school & University)/HS_SCHOOL_DATA.csv"


def main():
    with zipfile.ZipFile(DATASET_ZIP, "r") as zf:
        info = zf.getinfo(CSV_MEMBER)
        print(f"FILE: {CSV_MEMBER}")
        print(f"COMPRESSED_BYTES: {info.compress_size}")
        print(f"UNCOMPRESSED_BYTES: {info.file_size}")

        with zf.open(CSV_MEMBER) as fh:
            df = pd.read_csv(fh, encoding="utf-8", low_memory=False)

    print(f"\nSHAPE: rows={df.shape[0]}, cols={df.shape[1]}")
    print("\nCOLUMNS & DTYPES:")
    for idx, col in enumerate(df.columns):
        missing_cnt = int(df[col].isna().sum())
        missing_pct = (missing_cnt / len(df)) * 100
        nunique = int(df[col].nunique(dropna=True))
        print(
            f"  {idx:02d}. {col:16s} | dtype={str(df[col].dtype):10s} | "
            f"missing={missing_cnt:7d} ({missing_pct:6.2f}%) | nunique={nunique}"
        )

    # Duplicate checks
    full_dups = int(df.duplicated().sum())
    feature_cols = [c for c in df.columns if c != "Unnamed: 0"]
    content_dups = int(df.duplicated(subset=feature_cols).sum())
    print(f"\nDUPLICATES (all columns): {full_dups}")
    print(f"DUPLICATES (excluding Unnamed: 0): {content_dups}")

    # Check code uniqueness if present
    if "code" in df.columns:
        print(f"CODE column nunique={df['code'].nunique(dropna=True)}, nulls={df['code'].isna().sum()}")

    # Sample records (first 3 rows transposed for readability)
    print("\nSAMPLE RECORDS (first 3 rows):")
    print(df.head(3).to_string())

    # Numeric columns statistical summary
    num_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    print(f"\nNUMERIC COLUMNS ({len(num_cols)}):")
    desc = df[num_cols].describe().T
    for col, row in desc.iterrows():
        print(
            f"  {col:16s} | count={int(row['count']):7d} | mean={row['mean']:8.3f} | "
            f"std={row['std']:8.3f} | min={row['min']:8.3f} | 25%={row['25%']:8.3f} | "
            f"50%={row['50%']:8.3f} | 75%={row['75%']:8.3f} | max={row['max']:8.3f}"
        )

    # Check invalid / outlier values in HS, PRO core, and birthyear
    hs_cols = ["CR.HS", "MATH.HS", "NS.HS", "SC.HS", "ENG.HS"]
    pro_core_cols = ["QR.PRO", "CR.PRO", "CS.PRO", "ENG.PRO", "WC.PRO"]
    print("\nRANGE / ANOMALY CHECKS:")
    for col in hs_cols + pro_core_cols:
        if col in df.columns:
            s = df[col].dropna()
            print(
                f"  {col:10s} | <0: {int((s < 0).sum())} | ==0: {int((s == 0).sum())} | "
                f">100: {int((s > 100).sum())} | min={s.min():.3f} | max={s.max():.3f}"
            )

    if "birthyear" in df.columns:
        by = pd.to_numeric(df["birthyear"], errors="coerce")
        print(
            f"  birthyear  | non_numeric_non_null={int(df['birthyear'].notna().sum() - by.notna().sum())} | "
            f"<1950: {int((by < 1950).sum())} | >2010: {int((by > 2010).sum())} | "
            f"min={by.min()} | max={by.max()}"
        )
        print("  birthyear top 10 values:", by.value_counts(dropna=False).head(10).to_dict())

    # Completeness of HS block and PRO core block
    hs_complete = int(df[hs_cols].notna().all(axis=1).sum())
    pro_core_complete = int(df[pro_core_cols].notna().all(axis=1).sum())
    both_complete = int((df[hs_cols].notna().all(axis=1) & df[pro_core_cols].notna().all(axis=1)).sum())
    print(
        f"\nRECORD LINKAGE / COMPLETENESS:"
        f"\n  All 5 HS scores present: {hs_complete} ({hs_complete/len(df)*100:.2f}%)"
        f"\n  All 5 PRO core scores present: {pro_core_complete} ({pro_core_complete/len(df)*100:.2f}%)"
        f"\n  Both HS + PRO core complete: {both_complete} ({both_complete/len(df)*100:.2f}%)"
    )

    # Categorical / object columns summary
    obj_cols = [c for c in df.columns if c not in num_cols]
    print(f"\nCATEGORICAL / NON-NUMERIC COLUMNS ({len(obj_cols)}):")
    for col in obj_cols:
        vc = df[col].value_counts(dropna=False).head(8)
        formatted = {str(k): int(v) for k, v in vc.items()}
        print(f"  {col:16s} | dtype={str(df[col].dtype):8s} | nunique={df[col].nunique(dropna=True):6d} | top={json.dumps(formatted, ensure_ascii=False)}")


if __name__ == "__main__":
    main()

