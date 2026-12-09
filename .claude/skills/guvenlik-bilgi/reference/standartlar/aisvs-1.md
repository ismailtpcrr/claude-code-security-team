# OWASP AISVS 1.0 — gereksinimler (resmî veri, betikle üretildi)

- Kaynak: https://github.com/OWASP/AISVS (etiket v1.0, dizin 1.0/en/0x10-C*.md)
- Sürüm: 1.0
- Lisans: CC-BY-SA-4.0 (Creative Commons Attribution Share Alike 4.0 International) — atıfla uyarlanabilir, aynı lisansla paylaşılır. © OWASP Foundation.
- İndirme tarihi: 2026-12-05
- Sayım: 191 gereksinim, 12 bölüm; L1=51, L2=95, L3=45
- Seviye gösterimi: her madde resmî tablodaki seviyeyle etiketlidir (kümülatif kullanım: L2 hedefi = L1+L2).

## İçindekiler

- C1 Training Data Integrity & Traceability (13 madde)
- C2 Input Validation (12 madde)
- C3 Model Lifecycle Management & Change Control (15 madde)
- C4 Infrastructure, Configuration & Deployment Security (14 madde)
- C5 Access Control & Identity for AI Components & Users (11 madde)
- C6 Supply Chain Security for Models (7 madde)
- C7 Model Behavior, Output Control & Safety Assurance (13 madde)
- C8 Memory, Embeddings & Vector Database Security (11 madde)
- C9 Orchestration & Agentic Security (34 madde)
- C10 Model Context Protocol (MCP) Security (23 madde)
- C11 Adversarial Robustness (17 madde)
- C12 Monitoring, Logging & Anomaly Detection (21 madde)

## C1 Training Data Integrity & Traceability

### C1.1 Training Data Origin & Data Security

- **C1.1.1** (L1) Verify that training data includes only features, attributes, and fields required for the model's stated purpose.
- **C1.1.2** (L2) Verify that an up-to-date inventory is kept of every training-data source, including its origin, responsible party, license, collection method, intended use constraints, and processing history.
- **C1.1.3** (L2) Verify that data integrity is provided when training data is stored and transferred.
- **C1.1.4** (L2) Verify that integrity monitoring is applied to guard against unauthorized modifications or corruption of training data.
- **C1.1.5** (L3) Verify that datasets are watermarked so their use can be attributed and any unauthorized use detected.

### C1.2 Data Labeling and Annotation Security

- **C1.2.1** (L1) Verify that labeling platforms enforce access controls that restrict who can create, modify, or approve annotations.
- **C1.2.2** (L2) Verify that cryptographic integrity is applied to labeling artifacts.
- **C1.2.3** (L2) Verify that sensitive information in labels is redacted, anonymized, or encrypted before being used in any labeling artifact.

### C1.3 Training Data Quality and Security Assurance

- **C1.3.1** (L2) Verify that training and fine-tuning pipelines implement poisoning detection techniques to identify potential data poisoning or unintentional corruption in training data.
- **C1.3.2** (L2) Verify that automatically generated labels are subject to confidence thresholds and consistency checks to detect misleading or low-confidence labels.
- **C1.3.3** (L2) Verify that models used in security-relevant decisions are evaluated for bias patterns.
- **C1.3.4** (L2) Verify that disallowed content is detected and removed before training.
- **C1.3.5** (L3) Verify that defenses against clean-label poisoning attacks are implemented.

## C2 Input Validation

### C2.1 Prompt Injection Defenses

- **C2.1.1** (L1) Verify that input normalization is applied before tokenization or embedding.
- **C2.1.2** (L1) Verify that encoding and representation smuggling in inputs is detected and mitigated. Approved mitigations include canonicalization, strict schema validation, policy-based rejection, or explicit marking.
- **C2.1.3** (L1) Verify that all inputs that could steer model behavior are treated as untrusted and screened by a prompt injection detection ruleset or classifier, with flagged inputs blocked.
- **C2.1.4** (L1) Verify that input length controls prevent content from exceeding the context window. The controls must reject inputs that exceed token limits rather than truncating them.
- **C2.1.5** (L1) Verify that the system implements a character set restriction for all inputs. The restriction must use an allow-list approach that permits only characters that are explicitly required.
- **C2.1.6** (L2) Verify that the system enforces an instruction hierarchy in which system and developer messages override user instructions and other untrusted inputs, even after user instructions have been processed.
- **C2.1.7** (L2) Verify that reserved special tokens are encoded as literal characters and cannot be injected into the model context.
- **C2.1.8** (L3) Verify that the system can detect many-shot jailbreaking patterns.

### C2.2 Content & Policy Screening

- **C2.2.1** (L1) Verify that every prompt is scored by a content classifier for violence, self-harm, hate, and sexual content against configurable thresholds. Prompts that exceed those thresholds are rejected or sanitized before reaching the model context.
- **C2.2.2** (L1) Verify that prompt content classification is evaluated for unsupported languages.
- **C2.2.3** (L2) Verify that non-text inputs (image/video/audio) are checked for adversarial perturbations, steganographic payloads, hidden or embedded content, or known attack patterns.
- **C2.2.4** (L3) Verify that coordinated attacks spanning multiple input types (e.g., steganographic payloads in images combined with prompt injection in text) are detected and blocked.

## C3 Model Lifecycle Management & Change Control

### C3.1 Model Authorization & Integrity

- **C3.1.1** (L1) Verify that a model registry maintains an inventory of all deployed model artifacts and their origin.
- **C3.1.2** (L2) Verify that all model artifacts (weights, configurations, tokenizers, base models, fine-tunes, adapters, and safety/policy models) are cryptographically signed by authorized entities.
- **C3.1.3** (L2) Verify that model cryptographic signatures are verified at deployment admission and on load.

### C3.2 Model Validation & Testing

- **C3.2.1** (L1) Verify that models undergo automated input validation testing, safety evaluation testing, and output sanitization testing before deployment.
- **C3.2.2** (L2) Verify that models subjected to post-training quantization are re-evaluated against the same safety and alignment test suite on the compressed artifact before deployment.
- **C3.2.3** (L3) Verify that provider model, version, or routing changes trigger security re-evaluation before continued use.

### C3.3 Controlled Deployment & Rollback

- **C3.3.1** (L2) Verify that production deployments implement rollout mechanisms with automated rollback triggers.
- **C3.3.2** (L2) Verify that rollback capabilities restore the complete model state.
- **C3.3.3** (L2) Verify that model versions running in parallel use isolated runtime state so that AI-specific shared resources are not shared across deployments.

### C3.4 Secure Development Practices

- **C3.4.1** (L1) Verify that AI-specific runtime components are not shared across environment boundaries (e.g., development, staging, production).
- **C3.4.2** (L2) Verify that model training and fine-tuning environments are isolated from production environments.

### C3.5 Pipeline Fine-Tuning

- **C3.5.1** (L2) Verify that models used in RLHF fine-tuning are versioned and integrity-verified before use in a training run.
- **C3.5.2** (L3) Verify that RLHF training stages include automated detection of reward hacking or reward model over-optimization.
- **C3.5.3** (L3) Verify that in multi-stage fine-tuning pipelines, each stage's output is integrity-verified before it is consumed by the next stage.
- **C3.5.4** (L3) Verify that fine-tuning checkpoints are registered as distinct artifacts.

## C4 Infrastructure, Configuration & Deployment Security

### C4.1 AI Workload Sandboxing & Validation

- **C4.1.1** (L1) Verify that AI models execute in isolated sandboxes.
- **C4.1.2** (L1) Verify that model artifact loading enforces an explicit allow-list of serialization formats that do not permit arbitrary code execution during deserialization.
- **C4.1.3** (L3) Verify that workload attestation is performed before model loading to provide proof that the execution environment has not been tampered with.
- **C4.1.4** (L3) Verify that confidential inference services protect model weights during runtime through isolated execution environments.

### C4.2 AI Hardware Security

- **C4.2.1** (L2) Verify that AI accelerator (GPU) firmware is version-pinned, signed, and attested at boot.
- **C4.2.2** (L3) Verify that execution within a trusted execution environment (TEE) provides hardware-enforced isolation, memory encryption, and integrity protection.
- **C4.2.3** (L3) Verify that AI accelerator (GPU) integrity is validated using hardware-based attestation mechanisms before each workload executes.
- **C4.2.4** (L3) Verify that accelerator (GPU) memory is isolated between workloads through partitioning mechanisms with memory sanitization between jobs.
- **C4.2.5** (L3) Verify that accelerator interconnects are restricted to approved topologies and authenticated endpoints.

### C4.3 Edge & Distributed AI Security

- **C4.3.1** (L1) Verify that edge AI devices authenticate to central infrastructure using strong authentication mechanisms.
- **C4.3.2** (L2) Verify that models deployed to edge or mobile devices are cryptographically signed during packaging, and that the on-device runtime validates these signatures or checksums before loading or inference.
- **C4.3.3** (L3) Verify that inference runtimes enforce process, memory, and file access isolation.
- **C4.3.4** (L3) Verify that model weights and sensitive parameters stored locally are encrypted using hardware-backed key stores or secure enclaves.
- **C4.3.5** (L3) Verify that models packaged within mobile, IoT, or embedded applications are encrypted at rest, and decrypted only inside a trusted runtime or secure enclave, preventing direct extraction from the app package or filesystem.

## C5 Access Control & Identity for AI Components & Users

### C5.1 Authentication

- **C5.1.1** (L3) Verify that high-risk AI operations (model deployment, weight export, training data access, production configuration changes) require step-up authentication.
- **C5.1.2** (L3) Verify that AI agents in federated or multi-system deployments authenticate using short-lived, minimal-scoped, cryptographically signed tokens.

### C5.2 AI Resource Authorization & Classification

- **C5.2.1** (L2) Verify that every AI resource (datasets, endpoints, vector collections, embedding indices, compute instances) enforces access controls with explicit allow-lists and default-deny policies.
- **C5.2.2** (L2) Verify that retrieval pipelines (e.g., RAG queries, embedding lookups) enforce the end-user's authorization context at each retrieval and assembly stage, rather than relying solely on the service account's permissions.
- **C5.2.3** (L2) Verify that sensitive data is retrieved via retrieval pipelines (e.g., RAG queries, embedding lookups) to prevent permanent storage in models.
- **C5.2.4** (L2) Verify that post-inference filtering mechanisms prevent responses from including data that the requester is not authorized to receive.
- **C5.2.5** (L2) Verify that the policy decision point for agent authorization is isolated from the agent's execution environment.
- **C5.2.6** (L3) Verify that privileged access to model weights, training pipelines, and production AI configuration is granted just in time, with a defined maximum session duration and automatic expiry. Zero Standing Privilege (ZSP) to these resources is encouraged.
- **C5.2.7** (L3) Verify that data classification labels propagate to downstream resources (embeddings, prompt caches, model outputs).

### C5.3 Multi-Tenant Isolation

- **C5.3.1** (L2) Verify that shared model serving infrastructure prevents one tenant's fine-tuning, inference, or embedding operations from influencing or observing another tenant's operations.
- **C5.3.2** (L3) Verify that one tenant cannot influence or observe another tenant's operations through shared compute resources. Satisfying this requirement typically requires hardware partitioning, confidential computing, or dedicated per-tenant compute allocation.

## C6 Supply Chain Security for Models

### C6.1 Model Artifact Integrity

- **C6.1.1** (L1) Verify that models are scanned for malicious code before import.
- **C6.1.2** (L1) Verify that model weights, datasets, and fine-tuning adapters are downloaded only from approved sources.
- **C6.1.3** (L2) Verify that every third-party model artifact can be integrity-verified.
- **C6.1.4** (L2) Verify that models pass a behavioral acceptance test suite before being promoted to any non-development environment.

### C6.2 AI BOM & Supply Chain Monitoring

- **C6.2.1** (L1) Verify that every model artifact publishes a version-controlled, machine-readable AI BOM listing datasets, weights, licenses, and data-origin statements.
- **C6.2.2** (L2) Verify that AI BOMs are cryptographically signed before deployment.
- **C6.2.3** (L2) Verify that AI BOM completeness checks fail the build if any component metadata is missing.

## C7 Model Behavior, Output Control & Safety Assurance

### C7.1 Output Format Enforcement

- **C7.1.1** (L1) Verify that the application validates all model outputs against a defined schema and rejects any output that does not match.
- **C7.1.2** (L1) Verify that model-generated output is bounded by length limits and termination controls.

### C7.2 Hallucination Detection & Mitigation

- **C7.2.1** (L2) Verify that the system assesses the reliability of generated answers using a confidence estimation method.
- **C7.2.2** (L2) Verify that the application automatically blocks answers or switches to a fallback message if the confidence score drops below a defined threshold.
- **C7.2.3** (L3) Verify that for responses classified as high-risk by policy, the system performs an additional verification step.

### C7.3 Output Safety

- **C7.3.1** (L1) Verify that automated classifiers scan every response and block content that matches defined harmful content categories.
- **C7.3.2** (L2) Verify that output filters detect and block responses that disclose system prompt content or backend data.
- **C7.3.3** (L2) Verify that model-generated output is prevented from triggering outbound requests.
- **C7.3.4** (L3) Verify that model outputs are checked for hidden, encoded, or misleading content created through homoglyphs, formatting, metadata, or structured fields.

### C7.4 Source Attribution & Citation Integrity

- **C7.4.1** (L1) Verify that responses generated using retrieval-augmented generation (RAG) include attribution to the source documents.
- **C7.4.2** (L1) Verify that RAG attributions are derived from retrieval metadata and are not generated by the model, so provenance cannot be fabricated.
- **C7.4.3** (L2) Verify that claims in a RAG response can be traced to the retrieved chunk.
- **C7.4.4** (L3) Verify that generated media is watermarked to prove it was AI-generated.

## C8 Memory, Embeddings & Vector Database Security

### C8.1 Access Controls on Memory & RAG Indices

- **C8.1.1** (L1) Verify that vector identifiers and namespaces enforce uniqueness per tenant and prevent cross-tenant collisions.
- **C8.1.2** (L2) Verify that document metadata tags are immutable after the initial write.
- **C8.1.3** (L2) Verify that retrieval operations enforce scope constraints.

### C8.2 Embedding Sanitization & Validation

- **C8.2.1** (L1) Verify that sensitive fields are detected before embedding and are masked, tokenized, or dropped.
- **C8.2.2** (L2) Verify that vectors that fall outside normal clustering patterns are flagged and quarantined before entering production indices.
- **C8.2.3** (L2) Verify that agent outputs and tool outputs are not automatically written to trusted agent memory without explicit source validation.
- **C8.2.4** (L3) Verify that content crafted to manipulate retrieval results is detected and rejected or quarantined before vectorization.
- **C8.2.5** (L3) Verify that new content written to memory is checked for contradictions with what is already stored and that conflicts trigger alerts.

### C8.3 Memory Expiry & Revocation

- **C8.3.1** (L2) Verify that expired vectors are excluded from retrieval results.
- **C8.3.2** (L2) Verify that memory can be reset.
- **C8.3.3** (L3) Verify that quarantined content is retained but excluded from all retrieval results.

## C9 Orchestration & Agentic Security

### C9.1 Execution Budgets, Loop Control, and Circuit Breakers

- **C9.1.1** (L1) Verify that per-tool quotas and timeouts (e.g., CPU, memory, disk, egress, and execution time) are enforced.
- **C9.1.2** (L1) Verify that per-execution budgets (e.g., max recursion depth, token use, and monetary spend) are configured and enforced by the runtime.
- **C9.1.3** (L2) Verify that a swarm-level kill-switch exists that can halt all active agent instances.

### C9.2 High-Impact Action Approval and Irreversibility Controls

- **C9.2.1** (L1) Verify that the agent runtime blocks execution of privileged, high-impact, or irreversible actions until explicit human approval is received and verified.
- **C9.2.2** (L2) Verify that approval requests display canonicalized and complete action parameters, such as diffs, commands, recipients, amounts, resources, and scopes, without truncation or unsafe transformation.
- **C9.2.3** (L2) Verify that each high-impact action has a trusted reversibility classification, such as read-only, reversible, externally reversible, or irreversible.
- **C9.2.4** (L2) Verify that the agent runtime enforces reversibility classifications by blocking, requiring approval, or restricting actions based on their impact and ability to be reversed.
- **C9.2.5** (L2) Verify that any self-modification capability (e.g., prompt rewriting, tool-list changes, parameter updates) is restricted by enforceable boundaries.
- **C9.2.6** (L2) Verify that agentic systems include an AI-augmented review of planned high-risk actions before execution that adds to, and does not replace, the deterministic policy gate.
- **C9.2.7** (L2) Verify that the AI-augmented review mechanism is protected against manipulation by adversarial inputs, and cannot be overridden or bypassed through prompt injection.
- **C9.2.8** (L3) Verify that approvals are cryptographically bound to action parameters, requester identity, execution context, and a unique single-use nonce.
- **C9.2.9** (L3) Verify that cryptographic key material or credentials used to issue approvals are isolated from the agent runtime.
- **C9.2.10** (L3) Verify that approval gates for multi-step or multi-agent action chains enforce the highest-impact reversibility classification present anywhere in the chain.

### C9.3 Component Isolation and Tool Authorization

- **C9.3.1** (L1) Verify that each tool/plugin executes in a least-privilege sandbox or is otherwise isolated from model operations.
- **C9.3.2** (L1) Verify that tool outputs are validated against schemas.
- **C9.3.3** (L2) Verify that tool manifests declare required privileges, resource limits, and output validation requirements.
- **C9.3.4** (L2) Verify that the runtime enforces the privileges, resource limits, and output-validation requirements declared in tool manifests.
- **C9.3.5** (L2) Verify that components processing untrusted data are isolated from tool-calling capabilities, ensuring that compromised data processing cannot trigger unauthorized tool invocations.
- **C9.3.6** (L2) Verify that there is architectural separation between processing of untrusted tool outputs and agent operations.
- **C9.3.7** (L2) Verify that external resources named in model output are verified against an approved allow-list or registry before the agent installs or invokes them.
- **C9.3.8** (L3) Verify that policy violations trigger automated tool containment.

### C9.4 Agent and Orchestrator Identity

- **C9.4.1** (L2) Verify that each agent instance has a unique cryptographic identity and authenticates as a first-class principal to downstream systems.
- **C9.4.2** (L2) Verify that agent-initiated actions are cryptographically bound to each step of the execution chain for non-repudiation.
- **C9.4.3** (L3) Verify that agent identity credentials rotate on a defined schedule.
- **C9.4.4** (L3) Verify that agent state persisted between invocations is integrity-protected.

### C9.5 Agent Authorization, Delegation, and Continuous Enforcement

- **C9.5.1** (L2) Verify that agent actions are authorized against fine-grained policies enforced by the runtime that restrict which tools an agent may invoke, and which parameter values it may supply.
- **C9.5.2** (L2) Verify that when an agent acts on a user's behalf, the runtime propagates an integrity-protected, scope-limited token that carries the user's authorization context and is enforced at every downstream call.
- **C9.5.3** (L2) Verify that all access control decisions are enforced by application logic or a policy engine, never by the AI model itself.
- **C9.5.4** (L2) Verify that secrets and credentials required by an agent at runtime are not exposed within the model's observable context, including the context window, system prompts, or tool call parameters.
- **C9.5.5** (L2) Verify that inter-agent task delegation is restricted by an explicit authorization policy.
- **C9.5.6** (L3) Verify that long-running agent sessions re-evaluate current backend authorization policy on every privileged action.

### C9.6 Shutdown and Graceful Degradation

- **C9.6.1** (L1) Verify that a manual kill-switch mechanism exists to immediately halt AI model inference and outputs.
- **C9.6.2** (L2) Verify that when a human-approval gate is not satisfied within the defined approval time, the system blocks the pending action.
- **C9.6.3** (L3) Verify that kill-switch commands are implemented through an out-of-band channel that is isolated from the agent runtime.

## C10 Model Context Protocol (MCP) Security

### C10.1 Component Integrity

- **C10.1.1** (L1) Verify that MCP components are obtained only from trusted sources and cryptographically verified.
- **C10.1.2** (L2) Verify that only allow-listed MCP servers are permitted.
- **C10.1.3** (L2) Verify that locally launched MCP servers run in a least-privilege sandbox with restricted file system, network, and system access.

### C10.2 Authentication & Authorization

- **C10.2.1** (L1) Verify that MCP servers validate access tokens for each request and do not rely on transport security alone.
- **C10.2.2** (L1) Verify that MCP servers validate the presented access token's issuer, audience, expiration, and scope claims in accordance with OAuth 2.1.
- **C10.2.3** (L1) Verify that MCP servers acting as OAuth 2.1 resource servers do not store or persist access tokens or user credentials.
- **C10.2.4** (L2) Verify that MCP tools/list returns only tools permitted by resource owners' authorized scopes.
- **C10.2.5** (L2) Verify that MCP servers enforce access control on every tool invocation, validating that the user's access token authorizes both the requested tool and the specific argument values supplied.
- **C10.2.6** (L2) Verify that MCP servers ensure all session artifacts are removed when a session terminates.
- **C10.2.7** (L2) Verify that MCP servers do not pass through access tokens received from clients to downstream APIs.

### C10.3 Secure Transport

- **C10.3.1** (L1) Verify that authenticated, encrypted streamable HTTP is used for MCP transport for remote services.
- **C10.3.2** (L1) Verify that stdio transport is permitted only in controlled local environments.
- **C10.3.3** (L2) Verify that MCP servers validate both the Origin header and the Host header independently on all HTTP-based transports to prevent DNS rebinding attacks.
- **C10.3.4** (L2) Verify that MCP clients enforce a minimum acceptable protocol version and reject initialize responses that propose a version below that minimum.
- **C10.3.5** (L3) Verify that access tokens between the MCP client and server are sender-constrained using mTLS or DPoP.

### C10.4 Schema, Message, and Input Validation

- **C10.4.1** (L1) Verify that MCP tools/list and tools/call responses are validated against their declared schemas before being injected into the model context.
- **C10.4.2** (L1) Verify that MCP tools/list and tools/call responses are screened for indirect prompt injection before being injected into the model context.
- **C10.4.3** (L1) Verify that MCP servers reject unrecognized or oversized parameters in function calls.
- **C10.4.4** (L2) Verify that all MCP servers enforce strict schema validation.
- **C10.4.5** (L2) Verify that all MCP transports enforce maximum payload size limits.
- **C10.4.6** (L2) Verify that MCP servers sign tool responses with a unique nonce and timestamp so MCP clients can detect replay attempts.
- **C10.4.7** (L2) Verify that MCP clients present users with explicit consent dialogue and cancellation options upon installation of a local MCP server.
- **C10.4.8** (L3) Verify that MCP clients maintain a snapshot of tool definitions and that any change to a tool definition triggers re-approval before the modified tool can be invoked.

## C11 Adversarial Robustness

### C11.1 Model Alignment, Safety, and Robustness Testing and Training

- **C11.1.1** (L1) Verify that the model has undergone alignment and safety training or fine-tuning to prevent the model from generating disallowed content categories.
- **C11.1.2** (L1) Verify that a version-controlled alignment test suite is run on every model update or release.
- **C11.1.3** (L1) Verify that models are evaluated against known adversarial attack techniques relevant to their modality.
- **C11.1.4** (L2) Verify that models are hardened against adversarial inputs.
- **C11.1.5** (L3) Verify that an automated evaluator measures harmful-content rate and flags regressions beyond a defined threshold.

### C11.2 Membership-Inference and Model-Inversion Mitigation

- **C11.2.1** (L1) Verify that model-inferred sensitive attributes are not directly returned in outputs.
- **C11.2.2** (L1) Verify that inference endpoints enforce per-principal and global rate limits sized to the extraction threat model, and not solely as a generic API throttle.
- **C11.2.3** (L2) Verify that model outputs are calibrated to reduce overconfident predictions.
- **C11.2.4** (L2) Verify that training on sensitive datasets employs differentially-private optimization.
- **C11.2.5** (L3) Verify that membership-inference attack simulations demonstrate that attack accuracy does not exceed random guessing on evaluated data.

### C11.3 Model-Extraction Defense

- **C11.3.1** (L1) Verify that query-pattern analysis feeds an extraction-attempt detector.
- **C11.3.2** (L2) Verify that raw model outputs are not directly exposed beyond the application backend, and that externally visible responses are calibrated to the extraction risk level.
- **C11.3.3** (L3) Verify that model watermarking or fingerprinting techniques are applied so that unauthorized copies can be identified.
- **C11.3.4** (L3) Verify that detection of suspected extraction triggers response measures.

### C11.4 Model Runtime Anomaly Detection

- **C11.4.1** (L2) Verify that inputs from external or untrusted sources pass through anomaly detection before model inference.
- **C11.4.2** (L2) Verify that inputs flagged as anomalous trigger gating actions.
- **C11.4.3** (L3) Verify that the safety violation feedback pipeline includes poisoning detection and human review gates to prevent adversarial manipulation of the improvement mechanism.

## C12 Monitoring, Logging & Anomaly Detection

### C12.1 Request & Response Logging

- **C12.1.1** (L1) Verify that AI interactions are logged with session context and AI-specific telemetry.
- **C12.1.2** (L2) Verify that safety filtering and policy decisions are logged with sufficient detail to support audit, debugging, and forensic analysis of content moderation systems.
- **C12.1.3** (L2) Verify that log entries for AI inference events follow a structured, interoperable schema that includes at least the model identifier, token usage (input and output), provider name, and operation type.
- **C12.1.4** (L2) Verify that RAG pipeline retrieval events are logged, including the query, documents retrieved, and knowledge source.

### C12.2 Detection and Alerting

- **C12.2.1** (L1) Verify that the system detects and alerts on known jailbreak patterns, prompt injection attempts, and adversarial inputs.
- **C12.2.2** (L2) Verify that behavioral anomaly detection identifies unusual conversation patterns, excessive retry attempts, or probing behaviors.
- **C12.2.3** (L2) Verify that custom rules detect AI-specific threat patterns for coordinated jailbreak attempts, prompt injection, and system prompt extraction attempts.
- **C12.2.4** (L2) Verify that extraction-alert events include offending query metadata to support investigation.
- **C12.2.5** (L2) Verify that token usage is tracked at granular attribution levels including per user, per session, per feature endpoint, and per team or workspace.
- **C12.2.6** (L3) Verify that LLM API traffic is monitored for covert-channel indicators and communication signatures to identify malware and command-and-control (C2) activity.

### C12.3 Model, Data, and Performance Drift Detection

- **C12.3.1** (L1) Verify that data drift detection monitors input distribution changes that may impact model performance, using statistically validated methods matched to the input data type (e.g., KS test or PSI for tabular numeric features, embedding-distance metrics for text or image).
- **C12.3.2** (L2) Verify that hallucination detection monitors identify and flag model outputs that contain factually incorrect, inconsistent, or fabricated information.
- **C12.3.3** (L2) Verify that hallucination rates are tracked as continuous time-series metrics to enable trend analysis and detection of sustained model degradation.
- **C12.3.4** (L3) Verify that unexplained behavioral shifts are distinguished from gradual, expected operational drift.

### C12.4 Proactive Security Behavior Monitoring

- **C12.4.1** (L2) Verify that autonomous action triggers include proactive behavior-pattern analysis, security evaluation, and threat-landscape assessment.
- **C12.4.2** (L2) Verify that audit logs capture security-critical proactive actions, including approver identity, timestamp, action parameters, and decision outcomes.
- **C12.4.3** (L2) Verify that kill-switch activations and override commands are logged.

### C12.5 Training Data & Model Lifecycle Audit

- **C12.5.1** (L1) Verify that dataset lineage records each dataset and its components, including all transformations, augmentations, and merges.
- **C12.5.2** (L1) Verify that all labeling activities are recorded in logs.
- **C12.5.3** (L2) Verify that all model changes generate immutable audit records.
- **C12.5.4** (L2) Verify that every ingested document is tagged at write time with source, writer identity, and timestamp.
