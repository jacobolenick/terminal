import Foundation
import FoundationModels

struct BridgeInput: Codable {
  var prompt: String
  var home: String?
}

struct BridgeOutput: Codable {
  var command: String
  var source: String
}

@main
enum EspressoFoundationBridge {
  static func main() async {
    let raw = FileHandle.standardInput.readDataToEndOfFile()
    guard !raw.isEmpty else {
      emitError("no_stdin")
      return
    }

    let decoder = JSONDecoder()
    let input: BridgeInput
    do {
      input = try decoder.decode(BridgeInput.self, from: raw)
    } catch {
      emitError("invalid_json")
      return
    }

    let trimmed = input.prompt.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else {
      emitError("empty_prompt")
      return
    }

    let home = (input.home ?? NSHomeDirectory()).replacingOccurrences(of: "\"", with: "")

    let instructions = """
    You turn plain-language requests into a single line of shell for zsh on macOS.
    Output rules: Reply with ONLY the command. No markdown, no backticks, no quotes around the whole command, no commentary.
    Prefer safe file operations: cd, ls, pwd, open, mkdir -p, touch. Use ~ for the user home when appropriate.
    The user's home directory is: \(home)
    If they ask to open a folder in Finder, use: open <path>
    If they ask to list files, use: ls
    Never suggest destructive commands like rm -rf / or disk formatting.
    """

    do {
      let session = LanguageModelSession(instructions: instructions)
      let response = try await session.respond(to: trimmed)
      let text = response.content
      let command = normalizeCommandLine(text)
      guard !command.isEmpty else {
        emitError("empty_model_output")
        return
      }
      let out = BridgeOutput(command: command, source: "foundation_models")
      emitOk(out)
    } catch {
      emitError("generation_failed", detail: String(describing: error))
    }
  }

  static func normalizeCommandLine(_ s: String) -> String {
    var t = s.trimmingCharacters(in: .whitespacesAndNewlines)
    if t.hasPrefix("```") {
      t = String(t.dropFirst(3))
      if let idx = t.firstIndex(of: "\n") {
        t = String(t[t.index(after: idx)...])
      }
      if let end = t.range(of: "```", options: .backwards) {
        t = String(t[..<end.lowerBound])
      }
    }
    t = t.trimmingCharacters(in: .whitespacesAndNewlines)
    if let first = t.split(separator: "\n", omittingEmptySubsequences: true).first {
      t = String(first).trimmingCharacters(in: .whitespacesAndNewlines)
    }
    return t
  }

  static func emitOk(_ out: BridgeOutput) {
    let enc = JSONEncoder()
    enc.outputFormatting = [.sortedKeys]
    if let data = try? enc.encode(out), let s = String(data: data, encoding: .utf8) {
      FileHandle.standardOutput.write(Data(s.utf8))
    }
  }

  static func emitError(_ code: String, detail: String? = nil) {
    var o: [String: String] = ["error": code]
    if let detail {
      o["detail"] = detail
    }
    if let data = try? JSONSerialization.data(withJSONObject: o),
       let s = String(data: data, encoding: .utf8)
    {
      FileHandle.standardOutput.write(Data(s.utf8))
    }
  }
}
