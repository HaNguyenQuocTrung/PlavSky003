export function isValidRegistrationPassword(password) {
  return typeof password === "string"
    && password.length >= 8
    && password.length <= 200
    && /[A-Za-z]/.test(password)
    && /\d/.test(password);
}
