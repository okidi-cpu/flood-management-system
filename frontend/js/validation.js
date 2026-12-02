// ═══════════════════════════════════════════════════════════════
// validation.js - Real-Time Form Validation
// ═══════════════════════════════════════════════════════════════

// ───────────────────────────────────────────────────────────────
// VALIDATION RULES - Define what is ALLOWED
// ───────────────────────────────────────────────────────────────

const ValidationRules = {
    // USERNAME: ONLY letters, hyphens, underscores (NO numbers!)
    validateUsername: (username) => {
        // Check if empty
        if (!username || username.trim().length === 0) {
            return {
                valid: false,
                message: '❌ Username is required'
            };
        }

        // Check length
        if (username.length < 3) {
            return {
                valid: false,
                message: '❌ Username must be at least 3 characters'
            };
        }

        if (username.length > 20) {
            return {
                valid: false,
                message: '❌ Username cannot exceed 20 characters'
            };
        }

        // STRICT: ONLY letters, hyphens, underscores
        // This regex means: start(^) + letters([a-zA-Z_-]) + end($)
        if (!/^[a-zA-Z_-]+$/.test(username)) {
            // Check what's wrong
            if (/[0-9]/.test(username)) {
                return {
                    valid: false,
                    message: '❌ Username cannot contain NUMBERS! Only letters, hyphens, underscores'
                };
            }

            if (/[!@#$%^&*()+=\[\]{};\':"\\|,.<>\/?]/.test(username)) {
                return {
                    valid: false,
                    message: '❌ Username cannot contain special characters! Only letters, hyphens (-), underscores (_)'
                };
            }

            if (/\s/.test(username)) {
                return {
                    valid: false,
                    message: '❌ Username cannot contain spaces!'
                };
            }

            return {
                valid: false,
                message: '❌ Username contains invalid characters'
            };
        }

        return {
            valid: true,
            message: '✅ Username is valid'
        };
    },

    // FULL NAME: ONLY letters, spaces, hyphens (NO numbers!)
    validateFullName: (name) => {
        // Check if empty
        if (!name || name.trim().length === 0) {
            return {
                valid: false,
                message: '❌ Full name is required'
            };
        }

        // Check length
        if (name.length < 2) {
            return {
                valid: false,
                message: '❌ Name must be at least 2 characters'
            };
        }

        if (name.length > 50) {
            return {
                valid: false,
                message: '❌ Name cannot exceed 50 characters'
            };
        }

        // STRICT: ONLY letters, spaces, hyphens
        if (!/^[a-zA-Z\s-]+$/.test(name)) {
            // Check what's wrong
            if (/[0-9]/.test(name)) {
                return {
                    valid: false,
                    message: '❌ Name cannot contain NUMBERS! Only letters, spaces, and hyphens'
                };
            }

            if (/[!@#$%^&*()+=\[\]{};\':"\\|,.<>\/?_]/.test(name)) {
                return {
                    valid: false,
                    message: '❌ Name cannot contain special characters! Only letters, spaces, hyphens'
                };
            }

            return {
                valid: false,
                message: '❌ Name contains invalid characters'
            };
        }

        // Check: at least one letter (not just spaces/hyphens)
        if (!/[a-zA-Z]/.test(name)) {
            return {
                valid: false,
                message: '❌ Name must contain at least one letter'
            };
        }

        // Check: no leading/trailing spaces
        if (name !== name.trim()) {
            return {
                valid: false,
                message: '❌ Name cannot have leading or trailing spaces'
            };
        }

        // Check: no multiple consecutive spaces
        if (name.includes('  ')) {
            return {
                valid: false,
                message: '❌ Name cannot have multiple consecutive spaces'
            };
        }

        return {
            valid: true,
            message: '✅ Full name is valid'
        };
    },

    // EMAIL: Standard email format
    validateEmail: (email) => {
        if (!email || email.trim().length === 0) {
            return {
                valid: false,
                message: '❌ Email is required'
            };
        }

        // Standard email regex
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(email)) {
            return {
                valid: false,
                message: '❌ Invalid email format (e.g., user@example.com)'
            };
        }

        return {
            valid: true,
            message: '✅ Email is valid'
        };
    },

    // PASSWORD: Minimum 6 characters
    validatePassword: (password) => {
        if (!password || password.length === 0) {
            return {
                valid: false,
                message: '❌ Password is required'
            };
        }

        if (password.length < 6) {
            return {
                valid: false,
                message: `❌ Password must be at least 6 characters (currently ${password.length})`
            };
        }

        if (password.length > 100) {
            return {
                valid: false,
                message: '❌ Password is too long (max 100 characters)'
            };
        }

        return {
            valid: true,
            message: '✅ Password is valid'
        };
    },

    // PASSWORD CONFIRMATION: Passwords match
    validatePasswordMatch: (password, confirmPassword) => {
        if (!confirmPassword) {
            return {
                valid: false,
                message: '❌ Please confirm your password'
            };
        }

        if (password !== confirmPassword) {
            return {
                valid: false,
                message: '❌ Passwords do not match'
            };
        }

        return {
            valid: true,
            message: '✅ Passwords match'
        };
    }
};

// ───────────────────────────────────────────────────────────────
// REAL-TIME VALIDATION HANDLERS
// ───────────────────────────────────────────────────────────────

class FormValidator {
    constructor() {
        this.initializeEventListeners();
        this.initializeTabSwitching();
    }

    // Initialize all event listeners
    initializeEventListeners() {
        // LOGIN FORM FIELDS
        const loginUsername = document.getElementById('loginUsername');
        const loginPassword = document.getElementById('loginPassword');
        const loginForm = document.getElementById('loginForm');

        if (loginUsername) {
            loginUsername.addEventListener('blur', () => this.validateField(loginUsername, 'username', 'login'));
            loginUsername.addEventListener('input', () => this.validateField(loginUsername, 'username', 'login'));
            loginUsername.addEventListener('focus', () => this.showHint(loginUsername));
        }

        if (loginPassword) {
            loginPassword.addEventListener('blur', () => this.validateField(loginPassword, 'password', 'login'));
            loginPassword.addEventListener('input', () => this.validateField(loginPassword, 'password', 'login'));
        }

        if (loginForm) {
            loginForm.addEventListener('submit', (e) => this.handleLoginSubmit(e));
            loginForm.addEventListener('reset', () => this.clearForm('login'));
        }

        // REGISTER FORM FIELDS
        const fullName = document.getElementById('fullName');
        const registerUsername = document.getElementById('registerUsername');
        const email = document.getElementById('email');
        const registerPassword = document.getElementById('registerPassword');
        const confirmPassword = document.getElementById('confirmPassword');
        const registerForm = document.getElementById('registerForm');

        if (fullName) {
            fullName.addEventListener('blur', () => this.validateField(fullName, 'fullName', 'register'));
            fullName.addEventListener('input', () => this.validateField(fullName, 'fullName', 'register'));
            fullName.addEventListener('focus', () => this.showHint(fullName));
        }

        if (registerUsername) {
            registerUsername.addEventListener('blur', () => this.validateField(registerUsername, 'username', 'register'));
            registerUsername.addEventListener('input', () => this.validateField(registerUsername, 'username', 'register'));
            registerUsername.addEventListener('focus', () => this.showHint(registerUsername));
        }

        if (email) {
            email.addEventListener('blur', () => this.validateField(email, 'email', 'register'));
            email.addEventListener('input', () => this.validateField(email, 'email', 'register'));
        }

        if (registerPassword) {
            registerPassword.addEventListener('blur', () => this.validateField(registerPassword, 'password', 'register'));
            registerPassword.addEventListener('input', () => {
                this.validateField(registerPassword, 'password', 'register');
                // Also check confirm password if it has value
                if (confirmPassword && confirmPassword.value) {
                    this.validatePasswordMatch(registerPassword, confirmPassword);
                }
            });
        }

        if (confirmPassword) {
            confirmPassword.addEventListener('blur', () => this.validatePasswordMatch(registerPassword, confirmPassword));
            confirmPassword.addEventListener('input', () => this.validatePasswordMatch(registerPassword, confirmPassword));
        }

        if (registerForm) {
            registerForm.addEventListener('submit', (e) => this.handleRegisterSubmit(e));
            registerForm.addEventListener('reset', () => this.clearForm('register'));
        }
    }

    // Initialize tab switching
    initializeTabSwitching() {
        const tabButtons = document.querySelectorAll('.tab-btn');

        tabButtons.forEach(button => {
            button.addEventListener('click', () => {
                const tabName = button.getAttribute('data-tab');

                // Remove active class from all tabs and buttons
                document.querySelectorAll('.tab-content').forEach(tab => {
                    tab.classList.remove('active');
                });

                document.querySelectorAll('.tab-btn').forEach(btn => {
                    btn.classList.remove('active');
                });

                // Add active class to clicked button and corresponding tab
                button.classList.add('active');
                document.getElementById(tabName).classList.add('active');
            });
        });
    }

    // Show hint when field is focused
    showHint(inputElement) {
        const hintElement = inputElement.nextElementSibling;
        if (hintElement && hintElement.classList.contains('hint-message')) {
            hintElement.style.display = 'block';
        }
    }

    // Validate individual field
    validateField(inputElement, fieldType, formType) {
        let validation;

        switch (fieldType) {
            case 'username':
                validation = ValidationRules.validateUsername(inputElement.value);
                break;
            case 'fullName':
                validation = ValidationRules.validateFullName(inputElement.value);
                break;
            case 'email':
                validation = ValidationRules.validateEmail(inputElement.value);
                break;
            case 'password':
                validation = ValidationRules.validatePassword(inputElement.value);
                break;
            default:
                return;
        }

        // Apply visual feedback
        this.applyValidationFeedback(inputElement, validation);

        return validation.valid;
    }

    // Validate password matching
    validatePasswordMatch(passwordElement, confirmElement) {
        const validation = ValidationRules.validatePasswordMatch(
            passwordElement.value,
            confirmElement.value
        );

        this.applyValidationFeedback(confirmElement, validation);
        return validation.valid;
    }

    // Apply visual feedback to input field
    applyValidationFeedback(inputElement, validation) {
        const errorElement = inputElement.nextElementSibling;
        const successElement = inputElement.parentElement.querySelector('.success-message');

        // Remove both error and success classes
        inputElement.classList.remove('error', 'success');

        if (validation.valid) {
            // Valid input
            inputElement.classList.add('success');
            if (successElement) {
                successElement.textContent = validation.message;
            }
            if (errorElement && errorElement.classList.contains('hint-message')) {
                const actualError = inputElement.parentElement.querySelector('.error-message');
                if (actualError) {
                    actualError.textContent = '';
                }
            }
        } else {
            // Invalid input
            inputElement.classList.add('error');
            if (errorElement && !errorElement.classList.contains('hint-message')) {
                errorElement.textContent = validation.message;
            } else {
                const errorMsg = inputElement.parentElement.querySelector('.error-message');
                if (errorMsg) {
                    errorMsg.textContent = validation.message;
                }
            }
        }
    }

    // Handle login form submission
    handleLoginSubmit(e) {
        e.preventDefault();

        const username = document.getElementById('loginUsername');
        const password = document.getElementById('loginPassword');
        const summary = document.getElementById('loginSummary');

        // Validate all fields
        const usernameValid = this.validateField(username, 'username', 'login');
        const passwordValid = this.validateField(password, 'password', 'login');

        // Show summary
        if (usernameValid && passwordValid) {
            this.showSuccessSummary(summary, ['Username valid', 'Password valid']);
            // Submit to backend
            this.submitLoginForm();
        } else {
            const errors = [];
            if (!usernameValid) errors.push('Username is invalid');
            if (!passwordValid) errors.push('Password is invalid');
            this.showErrorSummary(summary, errors);
        }
    }

    // Handle register form submission
    handleRegisterSubmit(e) {
        e.preventDefault();

        const fullName = document.getElementById('fullName');
        const username = document.getElementById('registerUsername');
        const email = document.getElementById('email');
        const password = document.getElementById('registerPassword');
        const confirmPassword = document.getElementById('confirmPassword');
        const summary = document.getElementById('registerSummary');

        // Validate all fields
        const nameValid = this.validateField(fullName, 'fullName', 'register');
        const usernameValid = this.validateField(username, 'username', 'register');
        const emailValid = this.validateField(email, 'email', 'register');
        const passwordValid = this.validateField(password, 'password', 'register');
        const passwordMatchValid = this.validatePasswordMatch(password, confirmPassword);

        // Show summary
        if (nameValid && usernameValid && emailValid && passwordValid && passwordMatchValid) {
            this.showSuccessSummary(summary, [
                'Full name valid',
                'Username valid',
                'Email valid',
                'Password valid',
                'Passwords match'
            ]);
            // Submit to backend
            this.submitRegisterForm();
        } else {
            const errors = [];
            if (!nameValid) errors.push('Full name is invalid');
            if (!usernameValid) errors.push('Username is invalid');
            if (!emailValid) errors.push('Email is invalid');
            if (!passwordValid) errors.push('Password is invalid');
            if (!passwordMatchValid) errors.push('Passwords do not match');
            this.showErrorSummary(summary, errors);
        }
    }

    // Show error summary
    showErrorSummary(summaryElement, errors) {
        summaryElement.classList.add('show', 'error');
        summaryElement.classList.remove('success');
        summaryElement.innerHTML = `
            <h4>⚠️ Please fix the following errors:</h4>
            <ul>
                ${errors.map(error => `<li>${error}</li>`).join('')}
            </ul>
        `;
        summaryElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // Show success summary
    showSuccessSummary(summaryElement, messages) {
        summaryElement.classList.add('show', 'success');
        summaryElement.classList.remove('error');
        summaryElement.innerHTML = `
            <h4>✅ All fields are valid!</h4>
            <ul>
                ${messages.map(msg => `<li>${msg}</li>`).join('')}
            </ul>
        `;
        summaryElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // Clear form
    clearForm(formType) {
        const summary = document.getElementById(formType === 'login' ? 'loginSummary' : 'registerSummary');
        summary.classList.remove('show');

        // Remove all error and success classes
        const inputs = document.querySelectorAll(`#${formType === 'login' ? 'loginForm' : 'registerForm'} input`);
        inputs.forEach(input => {
            input.classList.remove('error', 'success');
            const errorMsg = input.parentElement.querySelector('.error-message');
            if (errorMsg) {
                errorMsg.textContent = '';
            }
        });
    }

    // Submit login form to backend
    submitLoginForm() {
        const username = document.getElementById('loginUsername').value;
        const password = document.getElementById('loginPassword').value;

        console.log('🚀 Submitting login to backend:', { username, password: '***' });

        // Send to backend
        fetch('/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                console.log('✅ Login successful!');
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user)); // ✅ ADDED: save user object
                window.location.href = '/dashboard.html';
            } else {
                console.error('❌ Login failed:', data.message);
                alert('Login failed: ' + data.message);
            }
        })
        .catch(error => {
            console.error('❌ Error submitting login:', error);
            alert('Error: ' + error.message);
        });
    }

    // Submit register form to backend
    submitRegisterForm() {
        const fullName = document.getElementById('fullName').value;
        const username = document.getElementById('registerUsername').value;
        const email = document.getElementById('email').value;
        const password = document.getElementById('registerPassword').value;

        console.log('🚀 Submitting registration to backend:', { fullName, username, email, password: '***' });

        fetch('/api/auth/register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ full_name: fullName, username, email, password })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                console.log('✅ Registration successful!');
                alert('Registration successful! You can now login.');
                document.getElementById('registerForm').reset();
                document.querySelector('[data-tab="login"]').click();
            } else {
                console.error('❌ Registration failed:', data.message);
                alert('Registration failed: ' + data.message);
            }
        })
        .catch(error => {
            console.error('❌ Error submitting registration:', error);
            alert('Error: ' + error.message);
        });
    }
}

// Initialize form validator when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new FormValidator();
    console.log('✅ Form validation initialized!');
});