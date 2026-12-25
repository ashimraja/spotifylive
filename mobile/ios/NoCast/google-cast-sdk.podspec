# An empty stand-in. react-native-nitro-player asks for Google's Cast SDK, which this
# app does not use; without it the player compiles its Cast code out (canImport).
Pod::Spec.new do |s|
  s.name = 'google-cast-sdk'
  s.version = '4.8.99'
  s.summary = 'Leaves Google Cast out of the app.'
  s.homepage = 'https://github.com/riteshshukla04/react-native-nitro-player'
  s.license = { :type => 'MIT', :text => 'Contains no code.' }
  s.author = 'Nocturne'
  s.source = { :path => '.' }
  s.platform = :ios, '15.1'
  s.preserve_paths = '*.podspec' # a pod may not be empty
end
