use clap::{Parser, Subcommand};

mod commands;

#[derive(Parser)]
#[command(name = "lbd-cli")]
#[command(version, about = "CLI for local-business-directory", long_about = None)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Normalize Persian categories to English in businesses.json and data/provinces/*.json
    FixCategories {
        /// Path to a specific JSON file (default: all data files)
        #[arg(long)]
        file: Option<String>,
        /// Show what would change without writing files
        #[arg(long)]
        dry_run: bool,
    },
    /// Validate site data (businesses.json and provinces)
    Validate,
    /// Generate SEO pages (not implemented yet)
    GenerateSeo,
    /// Import businesses from OpenStreetMap (not implemented yet)
    ImportOsm {
        /// Province code like IR-27 or "all"
        #[arg(long)]
        province: Option<String>,
    },
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let cli = Cli::parse();

    match cli.command {
        Commands::FixCategories { file, dry_run } => {
            commands::fix_categories::run(file, dry_run)?;
        }
        Commands::Validate => {
            commands::validate::run()?;
        }
        Commands::GenerateSeo => {
            commands::generate_seo::run()?;
        }
        Commands::ImportOsm { province } => {
            commands::import_osm::run(province).await?;
        }
    }

    Ok(())
}
