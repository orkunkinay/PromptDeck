require 'json'
require 'psych'
def types(value)
  case value
  when Hash
    value.each_with_object({}) { |(key, child), output| output[key] = types(child) }
  when Array
    value.map { |child| types(child) }
  else
    value.class.name
  end
end
begin
  value = Psych.safe_load(STDIN.read, permitted_classes: [], permitted_symbols: [], aliases: false)
  puts JSON.generate({ ok: true, ruby: RUBY_VERSION, psych: Psych::VERSION, data: value, types: types(value) })
rescue StandardError => error
  puts JSON.generate({ ok: false, ruby: RUBY_VERSION, psych: Psych::VERSION, errorClass: error.class.name, error: error.message })
end
