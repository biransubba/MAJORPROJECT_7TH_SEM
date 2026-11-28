import assert from "node:assert/strict";

const HIGH_SCHOOL_SUBJECTS = [
  { key: "CR.HS", label: "Critical Reading (CR.HS)", shortLabel: "Critical Reading" },
  { key: "MATH.HS", label: "Mathematics (MATH.HS)", shortLabel: "Mathematics" },
  { key: "NS.HS", label: "Natural Sciences (NS.HS)", shortLabel: "Natural Sciences" },
  { key: "SC.HS", label: "Social & Citizenship (SC.HS)", shortLabel: "Social & Citizenship" },
  { key: "ENG.HS", label: "English (ENG.HS)", shortLabel: "English" }
];

const SURVEY_QUESTIONS = [
  { key: "int.s", label: "Internet Access at Home (int.s)" },
  { key: "comp.s", label: "Computer Access (comp.s)" },
  { key: "wasm.s", label: "Washing Machine in Household (wasm.s)" },
  { key: "car.s", label: "Car in Household (car.s)" }
];

function validateForm(formData) {
  const errors = {};

  for (const subject of HIGH_SCHOOL_SUBJECTS) {
    const val = formData[subject.key];
    if (val === "" || val === null || val === undefined) {
      errors[subject.key] = `${subject.shortLabel} score is required.`;
    } else {
      const num = Number(val);
      if (Number.isNaN(num)) {
        errors[subject.key] = "Score must be a valid number.";
      } else if (num < 0 || num > 100) {
        errors[subject.key] = "Score must be between 0 and 100.";
      }
    }
  }

  const birthyearVal = formData.birthyear;
  if (birthyearVal === "" || birthyearVal === null || birthyearVal === undefined) {
    errors.birthyear = "Birth year is required.";
  } else {
    const year = Number(birthyearVal);
    if (!Number.isInteger(year)) {
      errors.birthyear = "Birth year must be a whole year integer.";
    } else if (year < 1950 || year > 2010) {
      errors.birthyear = "Birth year must be between 1950 and 2010.";
    }
  }

  if (formData.gender !== "" && formData.gender !== "F" && formData.gender !== "M") {
    errors.gender = "Gender must be Female, Male, or Not specified.";
  }

  for (const q of SURVEY_QUESTIONS) {
    const val = formData[q.key];
    if (val !== "" && val !== "1" && val !== "0") {
      errors[q.key] = "Must be Yes, No, or Not specified.";
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}

function buildPayload(formData) {
  return {
    "CR.HS": Number(formData["CR.HS"]),
    "MATH.HS": Number(formData["MATH.HS"]),
    "NS.HS": Number(formData["NS.HS"]),
    "SC.HS": Number(formData["SC.HS"]),
    "ENG.HS": Number(formData["ENG.HS"]),
    birthyear: parseInt(formData.birthyear, 10),
    gender: formData.gender ? formData.gender : null,
    "int.s": formData["int.s"] === "" ? null : Number(formData["int.s"]),
    "comp.s": formData["comp.s"] === "" ? null : Number(formData["comp.s"]),
    "wasm.s": formData["wasm.s"] === "" ? null : Number(formData["wasm.s"]),
    "car.s": formData["car.s"] === "" ? null : Number(formData["car.s"])
  };
}

console.log("=== Testing Client-Side Form Validation Logic ===");

// 1. All empty
const emptyRes = validateForm({
  "CR.HS": "", "MATH.HS": "", "NS.HS": "", "SC.HS": "", "ENG.HS": "",
  birthyear: "", gender: "", "int.s": "", "comp.s": "", "wasm.s": "", "car.s": ""
});
assert.equal(emptyRes.isValid, false);
assert.equal(Object.keys(emptyRes.errors).length, 6, "5 scores + birthyear required");
console.log("✓ Empty form correctly identifies all 6 required fields");

// 2. Score out of range
const rangeRes = validateForm({
  "CR.HS": "105", "MATH.HS": "-1", "NS.HS": "50", "SC.HS": "50", "ENG.HS": "50",
  birthyear: "2000", gender: "F", "int.s": "1", "comp.s": "1", "wasm.s": "1", "car.s": "0"
});
assert.equal(rangeRes.isValid, false);
assert.equal(rangeRes.errors["CR.HS"], "Score must be between 0 and 100.");
assert.equal(rangeRes.errors["MATH.HS"], "Score must be between 0 and 100.");
console.log("✓ Out-of-bounds scores (< 0 and > 100) correctly rejected");

// 3. Invalid birth year
const byRes = validateForm({
  "CR.HS": "65", "MATH.HS": "70", "NS.HS": "60", "SC.HS": "55", "ENG.HS": "68",
  birthyear: "1940", gender: "", "int.s": "", "comp.s": "", "wasm.s": "", "car.s": ""
});
assert.equal(byRes.isValid, false);
assert.equal(byRes.errors.birthyear, "Birth year must be between 1950 and 2010.");

const byDecRes = validateForm({
  "CR.HS": "65", "MATH.HS": "70", "NS.HS": "60", "SC.HS": "55", "ENG.HS": "68",
  birthyear: "2000.5", gender: "", "int.s": "", "comp.s": "", "wasm.s": "", "car.s": ""
});
assert.equal(byDecRes.isValid, false);
assert.equal(byDecRes.errors.birthyear, "Birth year must be a whole year integer.");
console.log("✓ Birth years outside 1950-2010 and non-integers correctly rejected");

// 4. Valid form and exact payload structure
const validData = {
  "CR.HS": "68.5",
  "MATH.HS": "74.0",
  "NS.HS": "65",
  "SC.HS": "58",
  "ENG.HS": "72",
  birthyear: "2004",
  gender: "F",
  "int.s": "1",
  "comp.s": "1",
  "wasm.s": "",
  "car.s": "0"
};
const validRes = validateForm(validData);
assert.equal(validRes.isValid, true);
assert.equal(Object.keys(validRes.errors).length, 0);

const payload = buildPayload(validData);
const expectedKeys = ["CR.HS", "MATH.HS", "NS.HS", "SC.HS", "ENG.HS", "birthyear", "gender", "int.s", "comp.s", "wasm.s", "car.s"];
assert.deepEqual(Object.keys(payload).sort(), expectedKeys.sort());
assert.equal(payload["CR.HS"], 68.5);
assert.equal(payload.birthyear, 2004);
assert.equal(payload.gender, "F");
assert.equal(payload["int.s"], 1);
assert.equal(payload["wasm.s"], null); // Empty string becomes null
assert.equal(payload["car.s"], 0);
console.log("✓ Valid form accepted and payload strictly matches 11 backend keys");

console.log("\n=== ALL CLIENT VALIDATION TESTS PASSED! ===");

