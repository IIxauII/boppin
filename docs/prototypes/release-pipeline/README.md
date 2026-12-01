# Release pipeline prototype

Throwaway prototype for #21 (map: #2). Never merged: the decision is in #21's resolution comment.

- `release-pipeline.html`: open it in a browser, nothing to install. Three shapes of the pipeline, drawn beside the Worker's deploy, with scenarios to press through, who does what by hand, and where the keys are.
- `ask.swift`: asks boppin.de from a Mac runner with Apple's networking.
- `.github/workflows/proto-release.yml`, `ios/`, `android/`: the runner probes. `ios/` comes from the repo layout prototype.

Runs, none with a secret or a store:

1. https://github.com/IIxauII/boppin/actions/runs/46632049985: fastlane 2.242.0's `build_app` crashes on Xcode's JSON project (`project.pbxproj` doesn't exist), also with `skip_profile_detection`; `xcodebuild archive` works. An Android bundle signed with a throwaway key verifies.
2. https://github.com/IIxauII/boppin/actions/runs/46632614548: archives without `build_app`, versions from the command line, entitlements kept by ad-hoc signing. curl against boppin.de: challenged as `curl`, and as `CFNetwork` from the Mac runner (not from another machine); not as `okhttp`.
3. https://github.com/IIxauII/boppin/actions/runs/46632989222: Apple's networking against boppin.de from the Mac runner, not challenged.

Not run: store signing, uploads, the keyless login, the approval step.
