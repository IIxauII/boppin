// PROTOTYPE for #21: does boppin.de answer Apple's own networking stack from a GitHub runner?
import Foundation

for round in 1...3 {
    for path in ["/", "/s/nothing-here", "/api/nothing-here"] {
        let (_, response) = try await URLSession.shared.data(from: URL(string: "https://boppin.de" + path)!)
        let http = response as! HTTPURLResponse
        print(round, path, http.statusCode, http.value(forHTTPHeaderField: "cf-mitigated") ?? "not challenged")
    }
}
