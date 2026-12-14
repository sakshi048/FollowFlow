# Screen map
Open [the preview](wireframes.html) locally. The sample represents one employee's queue. Deadlines use relative days. The working product needs timestamps, access checks and persistent history. Selecting a card opens the keyboard-friendly stage control. Drag and drop comes during implementation.

| Screen | Entry and primary action | Empty or failure state |
|---|---|---|
| /dashboard | Select a metric to inspect its records | Show zero counts, unavailable ratios and a retry on failed fetch |
| /my-day | Oldest first, record outcome and schedule replacement | All caught up, link to leads |
| /leads and /leads/[id] | Search company, add or edit in drawer | Clear search, keep invalid fields visible |
| /pipeline | Select deal, change stage, capture lost reason or convert | Preserve empty columns and restore rejected changes |
| /customers and /customers/[id] | Open a converted company | Offer link to pipeline |
| /service-desk and /service-desk/[id] | Review assignment, resolve or reopen | Keep draft if save fails |
| /audit-logs | Inspect newest events first | Show no matching events |

## Additional P0 layouts
```text
/login                         /enquiry
[FollowFlow 360]               [Request a callback]
[Email                  ]      [Name       ] [Company     ]
[Password            ◉  ]      [Email      ] [Phone       ]
[Sign in                ]      [Message                   ]
Forgot password?               [Send enquiry              ]
Generic error below form       Confirmation and reference

/notifications                 /users · Admin
[Unread | All]                 [Search] [Role] [+ Employee]
[Time] [Alert] [Open record]   Name | Role | Active | Edit
[Mark read]                    Drawer > Role > Manager > Save
```

Password recovery reuses the login shell for email submission and new password confirmation. Customer detail grows into a tabbed history in P1. On small screens use a scrollable navigation strip, stacked panels and full-width drawers. Return focus to the initiating control on dismissal.
