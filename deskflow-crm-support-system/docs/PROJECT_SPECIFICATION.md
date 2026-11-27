# DeskFlow CRM — Project Specification

## Project purpose
Build a role-aware customer relationship and support ticket management application for a small service business.

## Visual identity
- DeskFlow monogram uses the letter D.
- Navy, cobalt-blue, cyan and pale blue-grey palette; distinct from the other portfolio project themes.

## User roles
- Administrator: full workspace oversight, customer management, team account creation, ticket assignment and reporting.
- Support agent: manage tickets, update status and priority, comment on requests, view customer directory and reports.
- Customer: create support requests, view their own tickets and add comments to their own ticket conversations.

## Core entities
- User
- Customer
- Ticket
- Comment
- Activity

## Main workflows
1. User signs in with email and password.
2. API validates the password hash and returns a signed JWT.
3. Frontend sends the token with authenticated API requests.
4. Customer creates a ticket; the ticket is associated with their linked customer record.
5. Admin or agent creates a ticket for an existing customer.
6. Admin assigns a ticket to an active agent.
7. Agent updates status and priority.
8. Customer and support team add conversation comments.
9. Ticket changes and comments are recorded in an activity history.
10. Dashboard and reports query the SQLite database.

## Data and validation
- Passwords are stored as bcrypt hashes, never as plain text.
- SQL statements use parameter binding.
- Ticket statuses and priorities are restricted to defined values.
- Customer ticket access is checked on the API, not only hidden in the UI.
- Customer records with ticket history cannot be deleted, preserving ticket references.

## Portfolio demonstration points
- React component-based interface
- REST API design
- Authentication and role-based authorisation
- Relational data modelling with SQLite
- CRUD operations
- Search and filtering
- Error handling and form validation
- Persistent data storage
- Dashboard aggregation and reporting
- Responsive CSS layout
