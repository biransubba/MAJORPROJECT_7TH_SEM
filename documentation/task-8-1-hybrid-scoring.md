# Task 8.1: Hybrid Recommendation Scoring

## Status and scope

Implemented on 26 November 2026. The weights and score mapping below are **provisional initial design choices, not scientifically validated**. They must not be represented as psychometric validation, admission eligibility, or a scientific measure of career suitability.

Hard pathway, statutory prerequisite, exam-gated, restricted-career, and education-stage checks remain separate from scoring. A high hybrid score cannot make an ineligible career eligible.

## Ranking procedure

The Top 10 combines only careers in the existing eligible pathway states (`eligible_direct_pathway`, `pathway_compatible_education_required`, and `exam_gated_open_stream`) and ranks them by descending Hybrid Score. Prerequisite-gap, verification-required, and specialized-cadre careers remain outside that Top 10.

An explicit `targetDomain` is a hard filter for Top 10 selection. When a domain preference is provided, the same domain signal is also available as a soft score component: a matching career scores 100 and a cross-domain career scores 0. When no preference is provided, the signal is unavailable and has no score contribution.

## Provisional weights

| Education stage | Interest | Academic | Skills | Domain preference |
| --- | ---: | ---: | ---: | ---: |
| Class 10 | 0.80 | 0.10 | 0.00 | 0.10 |
| Class 12 | 0.65 | 0.15 | 0.08 | 0.12 |
| College | 0.45 | 0.05 | 0.35 | 0.15 |

Class 10 skills weight intentionally remains `0.00`.

## Signal handling

The hybrid score is the weighted mean of **only applicable measured signals**. If a signal is unavailable, its configured weight is excluded and the remaining applicable weights are proportionally renormalized. Missing data is never silently converted to zero.

- Interest: RIASEC congruence score.
- Academic: `strong_alignment = 90`, `moderate_alignment = 70`, and `developmental = 40`. Unscored, missing, or not-applicable academic information is unavailable rather than zero.
- Skills: coverage of the student's declared skills by the career's documented skill pool. A measured no-match is `0`; missing student skills or missing career skill requirements is unavailable.
- Domain: only measured when a preference was supplied.

For College students, the recommendation orchestration securely obtains `student.declaredSkills` from the authenticated student's own persisted profile when no per-request preview skills are supplied. The service passes a minimal sanitized profile into the pure recommendation engine; it does not expose password or other sensitive student fields.
