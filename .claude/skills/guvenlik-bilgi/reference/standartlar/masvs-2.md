# OWASP MASVS 2.1.0 — mobil kontroller ve MASWE başvuruları (betikle üretildi)

- Kaynak: https://github.com/OWASP/masvs (sürüm v2.1.0, OWASP_MASVS.yaml); MASWE başvuruları: https://github.com/OWASP/maswe (sürüm v1.0.0, OWASP_MASWE.yaml, `mappings.masvs-v2`)
- Sürüm: MASVS 2.1.0 / MASWE 1.0.0
- Lisans: CC-BY-SA-4.0 (Creative Commons Attribution Share Alike 4.0 International) — atıfla uyarlanabilir, aynı lisansla paylaşılır. © OWASP Foundation.
- İndirme tarihi: 2026-12-05
- Sayım: 24 kontrol, 8 grup; 118 MASWE başvurusu
- Başvuru: ilgili kontrolün altındaki MASWE zafiyet kimlikleri (ayrıntı için https://mas.owasp.org/MASWE/). Test adımları için MASTG kullanılır.

## İçindekiler

- MASVS-STORAGE Storage (2 kontrol)
- MASVS-CRYPTO Cryptography (2 kontrol)
- MASVS-AUTH Authentication and Authorization (3 kontrol)
- MASVS-NETWORK Network Communication (2 kontrol)
- MASVS-PLATFORM Platform Interaction (3 kontrol)
- MASVS-CODE Code Quality (4 kontrol)
- MASVS-RESILIENCE Resilience Against Reverse Engineering and Tampering (4 kontrol)
- MASVS-PRIVACY Privacy (4 kontrol)

## MASVS-STORAGE — Storage

- **MASVS-STORAGE-1** The app securely stores sensitive data.
  - başvuru (MASWE): MASWE-0001 Sensitive Data Stored Unencrypted in Private Storage; MASWE-0002 Sensitive Data Stored Unencrypted Outside of Private Storage; MASWE-0003 Cryptographic Keys Stored Outside of Platform Keystore; MASWE-0004 Sensitive Data Hardcoded in the App Package
- **MASVS-STORAGE-2** The app prevents leakage of sensitive data.
  - başvuru (MASWE): MASWE-0001 Sensitive Data Stored Unencrypted in Private Storage; MASWE-0002 Sensitive Data Stored Unencrypted Outside of Private Storage; MASWE-0005 Insertion of Sensitive Data into Logs; MASWE-0006 Sensitive Data Not Excluded From Backup; MASWE-0018 Lack of Authentication or Authorization on App Components; MASWE-0029 Insecure Deep Links; MASWE-0030 Improper Use of the Clipboard; MASWE-0031 Allowing Untrusted App Extensions; MASWE-0032 Insecure Intents; MASWE-0033 Sensitive Native Functionality Exposed in WebViews; MASWE-0034 WebViews Allow Access to Local Resources with Untrusted Content; MASWE-0036 Unnecessary Exposure of Sensitive Data via the User Interface; MASWE-0037 Unnecessary Exposure of Sensitive Data via Notifications; MASWE-0038 Insufficient Protection of Sensitive Data from Screenshots or Screen Recordings; MASWE-0040 Sensitive Data Leaked via Accessibility Services

## MASVS-CRYPTO — Cryptography

- **MASVS-CRYPTO-1** The app employs current strong cryptography and uses it according to industry best practices.
  - başvuru (MASWE): MASWE-0007 Improper Encryption; MASWE-0008 Improper Hashing; MASWE-0009 Improper Use of Message Authentication Code (MAC); MASWE-0010 Improper Generation of Cryptographic Signatures; MASWE-0011 Improper Verification of Cryptographic Signature; MASWE-0012 Improper Random Number Generation; MASWE-0047 Using Non-Standard APIs for Security-Critical Functionality
- **MASVS-CRYPTO-2** The app performs key management according to industry best practices.
  - başvuru (MASWE): MASWE-0001 Sensitive Data Stored Unencrypted in Private Storage; MASWE-0003 Cryptographic Keys Stored Outside of Platform Keystore; MASWE-0007 Improper Encryption; MASWE-0009 Improper Use of Message Authentication Code (MAC); MASWE-0010 Improper Generation of Cryptographic Signatures; MASWE-0013 Improper Cryptographic Key Generation; MASWE-0014 Improper Cryptographic Key Derivation; MASWE-0015 Cryptographic Key Rotation Not Implemented; MASWE-0016 Cryptographic Key Access Not Restricted; MASWE-0017 Device Secure Lock Not Enforced; MASWE-0020 Local Authentication Can Be Bypassed; MASWE-0022 Crypto Keys Not Invalidated on New Biometric Enrollment; MASWE-0046 Use of Deprecated APIs or Functionality

## MASVS-AUTH — Authentication and Authorization

- **MASVS-AUTH-1** The app uses secure authentication and authorization protocols and follows the relevant best practices.
  - başvuru (MASWE): MASWE-0018 Lack of Authentication or Authorization on App Components; MASWE-0019 Lack of Auto-fill Support for Credential Providers; MASWE-0047 Using Non-Standard APIs for Security-Critical Functionality
- **MASVS-AUTH-2** The app performs local authentication securely according to the platform best practices.
  - başvuru (MASWE): MASWE-0016 Cryptographic Key Access Not Restricted; MASWE-0020 Local Authentication Can Be Bypassed; MASWE-0021 Fallback to Non-biometric Credentials Allowed for Sensitive Transactions; MASWE-0022 Crypto Keys Not Invalidated on New Biometric Enrollment
- **MASVS-AUTH-3** The app secures sensitive operations with additional authentication.
  - başvuru (MASWE): MASWE-0016 Cryptographic Key Access Not Restricted; MASWE-0019 Lack of Auto-fill Support for Credential Providers; MASWE-0023 Step-Up Authentication Not Implemented for Sensitive Actions; MASWE-0024 Sensitive Data Accessible After Session Termination; MASWE-0025 Lack of Non-Repudiation for Critical Actions

## MASVS-NETWORK — Network Communication

- **MASVS-NETWORK-1** The app secures all network traffic according to the current best practices.
  - başvuru (MASWE): MASWE-0026 Network Traffic Not Encrypted; MASWE-0027 Insecure Certificate Validation; MASWE-0047 Using Non-Standard APIs for Security-Critical Functionality; MASWE-0062 No Application-Level Payload Encryption
- **MASVS-NETWORK-2** The app performs identity pinning for all remote endpoints under the developer's control.
  - başvuru (MASWE): MASWE-0028 Insecure Identity Pinning

## MASVS-PLATFORM — Platform Interaction

- **MASVS-PLATFORM-1** The app uses IPC mechanisms securely.
  - başvuru (MASWE): MASWE-0018 Lack of Authentication or Authorization on App Components; MASWE-0029 Insecure Deep Links; MASWE-0030 Improper Use of the Clipboard; MASWE-0031 Allowing Untrusted App Extensions; MASWE-0032 Insecure Intents
- **MASVS-PLATFORM-2** The app uses WebViews securely.
  - başvuru (MASWE): MASWE-0033 Sensitive Native Functionality Exposed in WebViews; MASWE-0034 WebViews Allow Access to Local Resources with Untrusted Content; MASWE-0035 WebViews Loading Untrusted Content; MASWE-0063 Debug Mechanisms Not Disabled
- **MASVS-PLATFORM-3** The app uses the user interface securely.
  - başvuru (MASWE): MASWE-0023 Step-Up Authentication Not Implemented for Sensitive Actions; MASWE-0036 Unnecessary Exposure of Sensitive Data via the User Interface; MASWE-0037 Unnecessary Exposure of Sensitive Data via Notifications; MASWE-0038 Insufficient Protection of Sensitive Data from Screenshots or Screen Recordings; MASWE-0039 App Vulnerable to Overlay Attacks; MASWE-0040 Sensitive Data Leaked via Accessibility Services

## MASVS-CODE — Code Quality

- **MASVS-CODE-1** The app requires an up-to-date platform version.
  - başvuru (MASWE): MASWE-0039 App Vulnerable to Overlay Attacks; MASWE-0041 Running on a Recent Platform Version Not Ensured; MASWE-0042 Latest Platform Version Not Targeted
- **MASVS-CODE-2** The app has a mechanism for enforcing app updates.
  - başvuru (MASWE): MASWE-0043 Enforced Updating Not Implemented
- **MASVS-CODE-3** The app only uses software components without known vulnerabilities.
  - başvuru (MASWE): MASWE-0044 Dependencies with Known Vulnerabilities; MASWE-0045 Compiler-Provided Security Features Not Used; MASWE-0046 Use of Deprecated APIs or Functionality; MASWE-0047 Using Non-Standard APIs for Security-Critical Functionality; MASWE-0048 Malicious Code Included in the App
- **MASVS-CODE-4** The app validates and sanitizes all untrusted inputs.
  - başvuru (MASWE): MASWE-0029 Insecure Deep Links; MASWE-0034 WebViews Allow Access to Local Resources with Untrusted Content; MASWE-0035 WebViews Loading Untrusted Content; MASWE-0045 Compiler-Provided Security Features Not Used; MASWE-0049 Unsafe Dynamic Code Loading; MASWE-0050 Unsafe Handling of Untrusted Data; MASWE-0057 App Resources Integrity Not Verified

## MASVS-RESILIENCE — Resilience Against Reverse Engineering and Tampering

- **MASVS-RESILIENCE-1** The app validates the integrity of the platform.
  - başvuru (MASWE): MASWE-0051 Root/Jailbreak Detection Not Implemented; MASWE-0052 App Virtualization Environment Detection Not Implemented; MASWE-0053 Emulated or Virtual Device Detection Not Implemented; MASWE-0054 Device Attestation Not Implemented
- **MASVS-RESILIENCE-2** The app implements anti-tampering mechanisms.
  - başvuru (MASWE): MASWE-0055 Malware Detection Not Implemented; MASWE-0056 App Attestation Not Implemented; MASWE-0057 App Resources Integrity Not Verified; MASWE-0058 Runtime Code Integrity Not Verified
- **MASVS-RESILIENCE-3** The app implements anti-static analysis mechanisms.
  - başvuru (MASWE): MASWE-0059 Code Obfuscation Not Implemented; MASWE-0060 Resource Obfuscation Not Implemented; MASWE-0061 Debug Artifacts Not Removed; MASWE-0062 No Application-Level Payload Encryption
- **MASVS-RESILIENCE-4** The app implements anti-dynamic analysis techniques.
  - başvuru (MASWE): MASWE-0051 Root/Jailbreak Detection Not Implemented; MASWE-0053 Emulated or Virtual Device Detection Not Implemented; MASWE-0063 Debug Mechanisms Not Disabled; MASWE-0064 Debugger Detection Not Implemented; MASWE-0065 Dynamic Analysis Tools Detection Not Implemented

## MASVS-PRIVACY — Privacy

- **MASVS-PRIVACY-1** The app minimizes access to sensitive data and resources.
  - başvuru (MASWE): MASWE-0066 Inadequate Permission Management; MASWE-0073 Inadequate Data Collection Declarations
- **MASVS-PRIVACY-2** The app prevents identification of the user.
  - başvuru (MASWE): MASWE-0067 Lack of Anonymization or Pseudonymisation Measures; MASWE-0068 Incorrect Use of Identifiers for User Tracking; MASWE-0069 Usage of Non-Privacy-Preserving Functionality; MASWE-0070 Inadequate Awareness for Privacy Relevant Actions; MASWE-0071 Inadequate Defaults for Privacy Relevant Actions
- **MASVS-PRIVACY-3** The app is transparent about data collection and usage.
  - başvuru (MASWE): MASWE-0072 Inadequate Privacy Policy; MASWE-0073 Inadequate Data Collection Declarations; MASWE-0074 Inadequate Tracking Domains Declarations; MASWE-0075 Non-Reproducible Builds
- **MASVS-PRIVACY-4** The app offers user control over their data.
  - başvuru (MASWE): MASWE-0076 Lack of Proper Data Management Controls; MASWE-0077 Inadequate Data Visibility Controls; MASWE-0078 Inadequate or Ambiguous User Consent Mechanisms
