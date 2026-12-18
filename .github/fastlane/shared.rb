def say(line)
  summary = ENV["GITHUB_STEP_SUMMARY"]
  File.write(summary, "#{line}\n\n", mode: "a") if summary
  UI.message(line)
end

def warn_owner(line)
  say("**Warning**: #{line}")
  $stdout.puts("::warning::#{line}")
end

POLL_SECONDS = 15

# A store refuses a build number it has taken once.
def next_build_number(taken, store)
  numbers = taken.map do |number|
    Integer(number.to_s, 10)
  rescue ArgumentError
    UI.user_error!("#{store} has taken the build number \"#{number}\", which is no whole number")
  end.uniq
  highest = numbers.max
  build_number = (highest || 0) + 1
  File.write(ENV.fetch("GITHUB_OUTPUT"), "build=#{build_number}\n", mode: "a")
  say("Build #{build_number}: #{highest ? "one past #{highest}, the highest of the #{numbers.size} build numbers #{store} has taken" : "#{store} has taken no build number yet"}.")
  build_number
end
