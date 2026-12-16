# What both boppin apps' Fastfiles (../../ios/fastlane/Fastfile, ../../android/fastlane/Fastfile) hold alike, which
# each loads with fastlane's import: the helpers become the Fastfile's own.

# The run's summary is where the owner reads what a run did and what it needs.
def say(line)
  summary = ENV["GITHUB_STEP_SUMMARY"]
  File.write(summary, "#{line}\n\n", mode: "a") if summary
  UI.message(line)
end

# Also on the run's page, where a warning in the summary alone goes unseen.
def warn_owner(line)
  say("**Warning**: #{line}")
  $stdout.puts("::warning::#{line}")
end

# How long a lane waits before it asks the store again.
POLL_SECONDS = 15

# The build-number job's rule: one past the highest build number the store has taken, since it refuses one it took
# once. A taken number that isn't a whole number fails the run, which then can't know what comes after it. Writes the
# number to the job's output and says it in the summary.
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
