# OWASP Top 10 for Agentic Applications 2026 — etiket listesi

- Kaynak: https://genai.owasp.org/top-10-for-agentic-applications-2026/ (alt sayfalar https://genai.owasp.org/agentic-applications-2026/asi01…asi10; PDF: OWASP-Top-10-for-Agentic-Applications-2026-12.6)
- Sürüm: 2026 (yayın 2025-12-09)
- Lisans: CC-BY-SA-4.0 (genai.owasp.org alt bilgisi: "Unless otherwise specified, all content on the site is Creative Commons Attribution-ShareAlike v4.0"); ayrı bir LICENSE dosyası doğrulanamadı
- İndirme tarihi: 2026-12-05
- Sayım: 10 madde
- Biçim: kimlik, resmî ad, 1–2 cümle resmî açıklama (ilk cümleler, İngilizce). Ek paket olarak seçildiğinde (`konular.md` "Ek paketler") her madde konu kontrolünde tek tek kapatılır (`aday` ya da `YOK — neden`); kimlikler ayrıca bulgunun `Kaynak` alanında etiket olarak yazılır.

## Maddeler

- **ASI01** Agent Goal Hijack
  - AI Agents exhibit autonomous ability to execute a series of tasks to achieve a goal. Due to inherent weaknesses in how natural-language instructions and related content are processed, agents and the underlying model cannot reliably distinguish instructions from related content.
- **ASI02** Tool Misuse and Exploitation
  - Agents can misuse legitimate tools due to prompt injection, misalignment, or unsafe delegation or ambiguous instruction – leading to data exfiltration, tool output manipulation or workflow hijacking.
- **ASI03** Identity and Privilege Abuse
  - Identity & Privilege Abuse exploits dynamic trust and delegation in agents to escalate access and bypass controls by manipulating delegation chains, role inheritance, control flows, and agent context; context includes cached credentials or conversation history across interconnected systems.
- **ASI04** Agentic Supply Chain Vulnerabilities
  - Agentic Supply Chain Vulnerabilities arise when agents, tools, and related artefacts they work with are provided by third parties and may be malicious, compromised, or tampered with in transit.
- **ASI05** Unexpected Code Execution (RCE)
  - Agentic systems – including popular vibe coding tools – often generate and execute code. Attackers exploit code-generation features or embedded tool access to escalate actions into remote code execution (RCE), local misuse, or exploitation of internal systems.
- **ASI06** Memory & Context Poisoning
  - Agentic systems rely on stored and retrievable information which can be a snapshot of its conversation history, a memory tool or expanded context, which supports continuity across tasks and reasoning cycles.
- **ASI07** Insecure Inter-Agent Communication
  - Multi agent systems depend on continuous communication between autonomous agents that coordinate via APIs, message buses, and shared memory, significantly expanding the attack surface. Decentralized architecture, varying autonomy, and uneven trust make perimeter-based security models ineffective.
- **ASI08** Cascading Failures
  - Agentic cascading failures occur when a single fault (hallucination, malicious input, corrupted tool, or poisoned memory) propagates across autonomous agents, compounding into system-wide harm.
- **ASI09** Human-Agent Trust Exploitation
  - Intelligent agents can establish strong trust with human users through their natural language fluency, emotional intelligence, and perceived expertise, known as anthropomorphism.
- **ASI10** Rogue Agents
  - Rogue Agents are malicious or compromised AI Agents that deviate from their intended function or authorized scope, acting harmfully, deceptively, or parasitically within multi-agent or human-agent ecosystems.
