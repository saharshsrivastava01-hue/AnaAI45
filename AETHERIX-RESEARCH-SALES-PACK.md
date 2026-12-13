# AETHERIX Agentic Research Platform — International Sales & Partnership Pack

**Version:** 0.1  
**Status:** Demonstrable front-end prototype; not a production agentic AI system  
**Repository:** https://github.com/saharshsrivastava01-hue/AnaAI45  
**Demo file:** `aetherix-agentic-research-platform.html`

## 1. Executive offer

AETHERIX proposes a human-supervised research workflow platform for AI laboratories and technical research teams. The intended product coordinates specialist software agents across research scoping, literature discovery, experiment planning, evaluation design, risk review and synthesis. Researchers remain responsible for source verification, scientific judgement and publication approval.

**Current offer:** a prototype demonstration and a paid discovery / pilot engagement. Do not sell it as autonomous AGI, validated scientific discovery, or a production-ready multi-agent platform.

## 2. What exists today

The v0.1 demo is a self-contained static HTML page. It:
- accepts a research question, domain and constraints;
- produces a deterministic research-planning template in the browser;
- presents six proposed workflow roles;
- lets a user copy or download the planning artifact;
- clearly discloses that it does not call an AI model, retrieve papers, run experiments, or send data to a server.

It is suitable for product discovery conversations and interface feedback. It is not suitable for relying on scientific results or handling confidential research data.

## 3. Proposed product architecture (future implementation)

These are target design specifications, not claims about implemented functionality.

| Layer | Proposed design |
|---|---|
| User experience | Web workspace, research projects, run history, review and export |
| Orchestration | Explicit workflow graph; bounded agent tasks; retries and timeouts |
| Model layer | Pluggable model adapters; customer-selected model/provider; no hidden model claims |
| Retrieval | Customer-approved corpus, metadata, citation capture, source provenance |
| Tools | Allow-listed search, document parsing, code execution in isolated sandbox, evaluation tools |
| Memory | Project-scoped, permissioned memory with retention controls |
| Evaluation | Golden task sets, rubric-based review, regression tests, cost/latency/quality tracking |
| Security | SSO/OIDC, RBAC, tenant isolation, encryption in transit/at rest, audit logs, secrets management |
| Governance | Human approval gates, source verification, export controls, safety review and incident process |
| Deployment | Customer cloud or controlled deployment option, subject to security and feasibility review |

### Initial technical stack proposal
- Frontend: TypeScript + React, accessible responsive interface.
- API: Python + FastAPI.
- Orchestration: explicit state-machine/workflow engine; agent framework selected after a technical spike.
- Persistence: PostgreSQL for projects, runs, permissions and audit metadata.
- Retrieval: pluggable vector search plus keyword search; customer corpus only.
- Background work: task queue and isolated workers.
- Observability: structured logs, traces, token/cost accounting and evaluation records.
- Deployment: containerised services with infrastructure-as-code and documented backup/restore.

Technology choices are provisional and should be confirmed with the pilot partner's security and infrastructure requirements.

## 4. Pilot scope

**Suggested 4–6 week paid pilot**
1. Week 1 — discovery, workflow selection, data classification and success criteria.
2. Week 2 — connect one approved model and one approved document corpus.
3. Week 3 — implement two workflows (research scoping and literature/evidence organisation).
4. Week 4 — evaluation set, human review and audit trail.
5. Weeks 5–6 — limited user test, performance/cost report, risk register and go/no-go recommendation.

**Pilot deliverables**
- Working private pilot for one agreed workflow.
- Source-linked evidence register, where supported by the connected retrieval source.
- Evaluation report against agreed test cases.
- Security/data-flow diagram and limitations register.
- Deployment and handover notes.
- Roadmap and production estimate.

No guarantee of scientific novelty, research breakthroughs, model accuracy, or publication acceptance.

## 5. Pricing proposal

Indicative commercial discussion ranges only; not validated market pricing, not a binding quote, and exclusive of applicable taxes, model/API usage, cloud infrastructure and third-party licences.

| Offer | Indicative price | Scope |
|---|---:|---|
| Prototype evaluation session | No charge for first 30-minute discussion | Demo and fit assessment; no custom integration |
| Paid discovery sprint | USD 2,000–5,000 | 1–2 weeks; requirements, architecture, data/security review, pilot plan |
| Research workflow pilot | USD 8,000–20,000 | 4–6 weeks; narrow workflow, agreed integrations and evaluation |
| Production implementation | USD 30,000–100,000+ | Scoped after pilot; deployment, controls, support and handover |
| Annual enterprise licence/support | Custom quote | Only after product maturity, security review and service-level definition |

For an early-stage founder, quote only work that can be staffed and delivered. Use milestone payments, a written statement of work, acceptance criteria, change control and explicit treatment of third-party costs. Do not imply that AETHERIX already has enterprise-grade certifications, a production SLA or a deployed research cloud.

## 6. Target buyer and qualification

**Primary buyers:** AI research labs, university research centres, applied AI groups and enterprise R&D teams.

**Good initial use cases**
- organising an internal literature review;
- converting a research question into a reproducible experiment plan;
- tracking evaluation protocols and model comparisons;
- preparing structured research briefs for human review.

**Disqualifiers for the first pilot**
- request for unsupervised scientific claims or autonomous publication;
- sensitive or regulated data without approved controls;
- requirement for certifications or uptime commitments not yet achieved;
- requests to bypass licensing, privacy, safety or platform rules.

## 7. Partnership pitch email

**Subject:** Research workflow pilot proposal — AETHERIX Agentic Research Platform

Dear Research Team,

I’m reaching out to introduce AETHERIX, an early-stage initiative developing a human-supervised agentic research workspace for technical and AI research teams.

Our initial prototype demonstrates a structured workflow for turning a research question into a research scope, evidence-collection plan, experiment outline, evaluation checklist and risk review. The current demonstration is deliberately transparent: it is a front-end planning prototype and does not yet perform live model inference, literature retrieval or autonomous experimentation.

We are seeking one research partner to help define and evaluate a narrow, useful pilot. A proposed 4–6 week engagement would select one research workflow, connect only partner-approved models and documents, define a small evaluation set, and report quality, traceability, cost and limitations. Researchers would retain control over source verification and all scientific decisions.

If this aligns with your group's needs, would you be open to a 30-minute discovery conversation? I can share the prototype and a draft pilot scope in advance.

Best regards,  
AETHERIX Research Platform  
Infocomm Solutions

## 8. Short company/product description

AETHERIX is an early-stage software initiative exploring human-supervised agentic workflows for research teams. Its first prototype focuses on research scoping, evidence planning, experiment design and evaluation checklists. The roadmap prioritises traceability, reproducibility, security and researcher control.

## 9. Claims and compliance guardrails

**Allowed, when accurate**
- “early-stage prototype”
- “agentic workflow concept”
- “human-supervised research planning”
- “seeking research design partners”
- “proposed integration” for features not yet implemented

**Do not claim**
- AGI, superintelligence, 1,000th-generation AI or human-level autonomous research;
- verified scientific discovery, proven accuracy or benchmark leadership;
- enterprise security certification, compliance, uptime or customer deployments that do not exist;
- a ₹10,000 crore valuation, assets, purchase order or guaranteed customer return;
- affiliations, endorsements, customer logos or partnerships without written permission.

## 10. Next build milestones

1. Replace deterministic demo output with a clearly identified model adapter.
2. Add authenticated projects, persistence and role-based access.
3. Add retrieval over a small, licensed test corpus with source provenance.
4. Add human review and approval checkpoints.
5. Build a repeatable evaluation harness and publish limitations.
6. Complete threat modelling, privacy review and deployment hardening before any confidential pilot.

**Commercial rule:** obtain a signed scope, data-processing terms where applicable, model/provider approvals, and milestone acceptance before handling partner data or promising delivery.
