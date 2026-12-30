# Fictional review fixtures

- `team.csv` models three contributors. Keep the comma in the first name, group the first person's later assignment without reordering the team, and allow two people to share Software.
- `review.csv` deliberately has two people named Robin Lee, a repeated assignment, a typo, a blank role and a changed name for D. Preserve separate IDs and block final text until the conflicting entries are corrected.

Both files are invented for testing. They contain no real paper metadata.

Compare `team.csv` with `revision.csv`. The second sheet introduces p4, swaps the first two IDs and removes Software from p3. The Chinese and English entries for Data curation are equivalent. These are changes to verify with the contributors, not an assessment of merit.
