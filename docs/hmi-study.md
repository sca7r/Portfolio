# The portfolio: who it is for, and what follows from that

23 December 2026. Looked at as a visitor: wide window and phone, light and dark, every robot page.

## Who comes, and what they want

| Visitor | Has | Comes from | Wants to know |
|---|---|---|---|
| Recruiter | under a minute | a CV or LinkedIn, often on a phone | role, experience, place, when, how to get in touch |
| Hiring engineer | 5 to 10 minutes | a link from the recruiter, often straight to one robot | is this real, what did Harsh do, how does Harsh think about problems |
| Somebody curious | 30 seconds | a shared link | something that moves and can be tried |

The page has one goal: an email. Everything else is proof.

## What already works

- The first screen says who, where, since when available, and has the email button.
- The robots look at the cursor, and every one leads to its story.
- Experience comes straight after the robots, with numbers.
- The home page loads about 2 MB. The video and the live demos load only when asked for.

## Findings and changes

| Finding | Why it matters | Change |
|---|---|---|
| Zing, Ming and Mingle were three days behind: "RL and visual SLAM come next", 1 kg, 5 motors | a hiring engineer reads a design study where there is a robot that maps, plans and docks | pages rewritten around what they do today |
| Their 3D model was the old body | the model is the first thing one sees | new model from the CAD: steering, cameras, lidar, the real tongues and sockets |
| The live demos were the sixth and seventh row of a list, and a phone needs several screens to get there | the best proof was the hardest to find | one line above the list leads to all three |
| Zing's page told what was planned, not how problems were solved | engineers ask about problems | "The box that crept": the fault, the cause, the result |
| Flux in Experience: "an AI agent reads the part from camera images" | not how it works; an engineer would ask | the model plans from the drawing, camera and laser find the joints |
| Ten project texts full of terms: "privacy-first MoE AI system", "eval-driven copilots" | a recruiter can't follow, an engineer has read it a hundred times | one or two plain sentences on what it does; the tools stay in the line below |
| "Under development" on three pages | says nothing | what it is and where it runs, in the facts |

## Kept on purpose

- **The order of the family** (by age) and the names: they are the story.
- **Three buttons on the first screen.** The demos have their own line, so no fourth.
- **One accent colour, one display font.** Nothing new was added to the style.

## Open

- **CV as a file.** Now one has to write an email to get it. Many recruiters won't, so a button "CV (PDF)" next to "Email me" is the change with the most effect. It needs a file from Harsh, without a private address or phone number.
- **Chhaya: built or not?** This site says the real one walks; the README in its repo says it has not been built yet. One of the two has to change.

## Checking after a change

`node links.test.mjs` finds missing files and anchors; `node drive.test.mjs` lets the robots chase the cursor and fails if two of them touch.

`node drive.test.mjs`, then look at the home page and the changed pages at 1280 and 390 px, in light and dark. After a change to Zing's CAD: `tools/zing-parts.py`, then `tools/zing-glb.mjs`.
