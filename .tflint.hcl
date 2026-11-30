# tflint settings, used by "npm run infra:check". The "terraform" ruleset ships inside
# tflint, so nothing extra is downloaded.
plugin "terraform" {
  enabled = true
  preset  = "recommended"
}

config {
  call_module_type = "local"
}
